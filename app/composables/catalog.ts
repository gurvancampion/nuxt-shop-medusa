import type { NuxtApp } from '#app'
import type { Market } from '#shared/types/market'

const pending = new WeakMap<NuxtApp, Map<string, Promise<unknown>>>()

/**
 * Runs `load` once per key at a time: a call made while the first one is in flight gets the same promise. A mega menu
 * panel opened while its `prefetch` is still loading waits for that request instead of sending it again
 */
export const loadOnce = <T>(key: string, load: () => Promise<T>, nuxtApp = useNuxtApp()): Promise<T> => {
  let inFlight = pending.get(nuxtApp)

  if (!inFlight) pending.set(nuxtApp, inFlight = new Map())

  const existing = inFlight.get(key)
  if (existing) return existing as Promise<T>

  const promise = load().finally(() => inFlight.delete(key))

  inFlight.set(key, promise)

  return promise
}

/** Whether the storefront has a backend. Built without one, the catalog is empty and nothing is requested */
export const hasBackend = (nuxtApp = useNuxtApp()) => !!nuxtApp.$config.public.medusa.backendUrl

/**
 * How long the requests a page can't do without, the catalog and the product row, may take, in seconds. A backend that
 * doesn't answer then gives the error page rather than holding the connection open
 */
export const CATALOG_TIMEOUT = 10

/** The payload key of a market's catalog, see `useCatalog()` */
export const catalogKey = (market: Market) => `catalog-${market.code}`

/**
 * A market's collections and categories from the payload, else loaded once and kept there, where `useCatalog()` finds
 * them. For loaders that also run outside a component, like a mega menu panel's `prefetch`
 */
export const fetchCatalog = (market: Market, nuxtApp = useNuxtApp()): Promise<Catalog> => {
  const key = catalogKey(market)
  const cached = keepCachedData(key, nuxtApp) as Catalog | undefined

  if (cached) return Promise.resolve(cached)
  if (!hasBackend(nuxtApp)) return Promise.resolve({ collections: [], categories: [], counted: true })

  return loadOnce(key, async () => {
    const catalog = await withTimeout(signal => loadCatalog(nuxtApp.$catalog, { signal }), CATALOG_TIMEOUT)

    nuxtApp.payload.data[key] = catalog

    return catalog
  }, nuxtApp)
}

/**
 * The store's collections and categories in the page's market, read once and kept for the visit. They come translated,
 * in the market's store locale. While `enabled` is false, nothing is loaded and the data is `null`, like on the search
 * page without a term; they load once it turns true
 */
export const useCatalog = (options: { lazy?: boolean, enabled?: MaybeRefOrGetter<boolean> } = {}) => {
  const market = useMarket()
  const enabled = () => toValue(options.enabled) ?? true

  // A key of its own while disabled, so the catalog's shared data is never replaced by `null`
  return useAsyncData(() => enabled() ? catalogKey(market.value) : `${catalogKey(market.value)}-disabled`, nuxtApp => enabled() ? fetchCatalog(market.value, nuxtApp) : Promise.resolve(null), {
    lazy: options.lazy,
    getCachedData: keepCachedData
  })
}

/**
 * The departments, the categories the main menu links to, and the types, the other top-level categories that have
 * products, minus `store.collection.hidden` in the app config, see `catalogSections`
 */
export const useCatalogSections = (catalog: MaybeRefOrGetter<Catalog | null | undefined>, menu: MaybeRefOrGetter<MenuItem[] | null | undefined>) => {
  const { store } = useAppConfig()

  return computed(() => catalogSections(toValue(catalog), toValue(menu), store.collection.hidden))
}

/** The products of the home page's row: the collection of `store.collection.featured`, else the newest */
export interface FeaturedProducts {
  /** Whether they're the featured collection's rather than the newest products */
  featured: boolean
  products: ProductCard[]
}

/** The payload key of a market's featured products, see `useFeaturedProducts()` */
const featuredProductsKey = (market: Market) => `featured-products-${market.code}`

/**
 * The products of the home page's row from the payload, else loaded once and kept there, where
 * `useFeaturedProducts()` finds them: four of the featured collection, whose handle is `store.collection.featured` in
 * the app config, or the four newest products when the store has no such collection. For loaders that also run
 * outside a component, like the search palette's suggestions. The app config is read before the first `await`
 */
export const fetchFeaturedProducts = (market: Market, nuxtApp = useNuxtApp()): Promise<FeaturedProducts> => {
  const key = featuredProductsKey(market)
  const cached = keepCachedData(key, nuxtApp) as FeaturedProducts | undefined
  const { store } = useAppConfig()

  if (cached) return Promise.resolve(cached)
  if (!hasBackend(nuxtApp)) return Promise.resolve({ featured: false, products: [] })

  return loadOnce(key, async () => {
    const catalog = await fetchCatalog(market, nuxtApp)
    const collection = catalog.collections.find(collection => collection.handle === store.collection.featured)
    const featured = {
      featured: !!collection,
      products: await withTimeout(signal => loadProductCards(nuxtApp.$catalog, market, { ...collection && catalogEntryFilter(collection), limit: 4 }, { signal }), CATALOG_TIMEOUT)
    }

    nuxtApp.payload.data[key] = featured

    return featured
  }, nuxtApp)
}

/**
 * The products of the home page's row, which the error page and the search palette show too, see
 * `fetchFeaturedProducts`
 */
export const useFeaturedProducts = (options: { lazy?: boolean } = {}) => {
  const market = useMarket()

  return useAsyncData(() => featuredProductsKey(market.value), nuxtApp => fetchFeaturedProducts(market.value, nuxtApp), {
    lazy: options.lazy,
    getCachedData: keepCachedData
  })
}
