import type { RouteLocationResolved } from 'vue-router'

// Runs the queries of a product or collection page as soon as a visitor rests the pointer on a link, touches it or
// focuses it, usually a few hundred milliseconds before the click. The page then reads them from the browser cache of
// `useStorefront()`, so it renders and its view transition starts without waiting on Shopify.
// Nuxt already prefetches the code of every visible link, this adds the data and the first images
export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const $img = useImage()
  const { shopify: { collection: { perPage } } } = useAppConfig()

  // Long enough to skip the links a pointer only crosses, like the other items of the mega menu on its way
  const INTENT_DELAY = 80

  // Once per URL and visit, the cache keeps the result for as long as the page would.
  // The `prefetch` middleware waits for one still on its way, so a quick click doesn't send the same queries twice
  const prefetches = new Map<string, Promise<void>>()
  // Links already looked at, prefetched or not, so moving over a card's image and title doesn't resolve its route again
  const seen = new Set<string>()

  // Same URL and same candidate as `NuxtImg` will pick, so the image is already decoded when the page shows it
  const warmImage = (image: ImageFieldsFragment | null | undefined, sizes: string) => {
    if (!image?.url) return

    const { src, srcset, sizes: imageSizes } = $img.getSizes(image.url, {
      provider: 'shopify',
      sizes,
      modifiers: { width: image.width ?? undefined, height: image.height ?? undefined }
    })

    const element = new Image()

    if (imageSizes) element.sizes = imageSizes
    if (srcset) element.srcset = srcset
    if (src) element.src = src
  }

  type Localization = Parameters<typeof productRecommendationsVariables>[1]
  type Storefront = ReturnType<typeof useStorefront>

  const prefetchProduct = async (storefront: Storefront, route: RouteLocationResolved, localization: Localization) => {
    const handle = String(route.params.handle)

    const [{ data }] = await Promise.all([
      storefront.request(PRODUCT_QUERY, { variables: productVariables(handle, route.query, localization), cache: 'long' }),
      storefront.request(PRODUCT_RECOMMENDATIONS_QUERY, { variables: productRecommendationsVariables(handle, localization), cache: 'long' })
    ])

    // The gallery leads with the image of the variant in the URL, see `ProductGallery`
    const media = flattenConnection(data?.product?.media)
    const variantUrl = data?.product?.selectedOrFirstAvailableVariant?.image?.url
    const lead = media.find(item => mediaUrl(item) === variantUrl) ?? media[0]

    if (lead?.__typename === 'MediaImage') warmImage(lead.image, PRODUCT_IMAGE_SIZES)
  }

  const prefetchCollection = async (storefront: Storefront, route: RouteLocationResolved, localization: Localization, locale: string) => {
    const search = collectionSearch(route.fullPath)
    const handle = route.params.handle ? String(route.params.handle) : undefined

    // The tabs of a department without nested menu items come from its products' tags, see `CollectionTabs`
    const { data: menu } = nuxtApp.runWithContext(() => useNuxtData<MenuItem[]>(`${locale}-menu-main-menu`)) as ReturnType<typeof useNuxtData<MenuItem[]>>
    const department = handle && menu.value?.find(item => item.kind === 'collection' && item.handle === handle)

    const [result] = await Promise.all([
      handle
        ? loadCollection(storefront, { handle, type: route.params.type ? String(route.params.type) : undefined, search, perPage, localization })
            .then(({ collection }) => flattenConnection(collection?.products))
        : loadAllProducts(storefront, { search, perPage, localization })
            .then(({ products }) => flattenConnection(products)),
      department && !department.children.length && handle ? loadDepartmentTags(storefront, handle, localization) : undefined,
      storefront.request(STORE_COLLECTIONS_QUERY, { variables: localization, cache: 'long' })
    ])

    // The first row of cards, which the page loads eagerly
    for (const product of result.slice(0, 4)) warmImage(flattenConnection(product.images)[0], PRODUCT_CARD_IMAGE_SIZES)
  }

  const prefetch = (href: string) => {
    if (seen.has(href)) return

    seen.add(href)

    const route = router.resolve(href)
    // Localized routes are named like `products-handle___de-de`
    const [name, locale] = String(route.name ?? '').split('___')

    if (prefetches.has(route.fullPath) || !locale || !['products-handle', 'collections-handle-type', 'collections-all'].includes(name!)) return

    const [language, country] = locale.split('-')
    const localization = toLocalizationParams({ language: language!, country: country! })
    const storefront = nuxtApp.runWithContext(() => useStorefront()) as Storefront

    const task = name === 'products-handle'
      ? prefetchProduct(storefront, route, localization)
      : prefetchCollection(storefront, route, localization, locale)

    // A failed prefetch costs nothing, the page fetches again on its own, and the next visit to the link retries
    prefetches.set(route.fullPath, task.catch(() => {
      prefetches.delete(route.fullPath)
      seen.delete(href)
    }))
  }

  const linkOf = (event: Event) => {
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null

    if (!link || link.origin !== window.location.origin || link.target === '_blank') return

    return link
  }

  const hrefOf = (link: HTMLAnchorElement) => `${link.pathname}${link.search}`

  // A touch fires `pointerover` too, and `pointercancel` once the browser takes it over to scroll
  let intent: { link: HTMLAnchorElement, timer: ReturnType<typeof setTimeout> } | undefined

  const cancel = (event: Event) => {
    if (intent && (event.type === 'pointercancel' || !intent.link.contains((event as PointerEvent).relatedTarget as Node | null))) {
      clearTimeout(intent.timer)
      intent = undefined
    }
  }

  document.addEventListener('pointerover', (event) => {
    const link = linkOf(event)

    if (!link || link === intent?.link || seen.has(hrefOf(link))) return
    if (intent) clearTimeout(intent.timer)

    intent = {
      link,
      timer: setTimeout(() => {
        intent = undefined
        prefetch(hrefOf(link))
      }, INTENT_DELAY)
    }
  }, { capture: true, passive: true })

  document.addEventListener('pointerout', cancel, { capture: true, passive: true })
  document.addEventListener('pointercancel', cancel, { capture: true, passive: true })

  // Keyboard focus says what comes next as surely as a click. A click, a tap shorter than the delay above, starts it
  // before the navigation does, so the middleware waits for it instead of the page sending the same queries
  for (const type of ['focusin', 'click']) {
    document.addEventListener(type, (event) => {
      const link = linkOf(event)

      if (!link) return
      if (intent?.link === link) {
        clearTimeout(intent.timer)
        intent = undefined
      }

      prefetch(hrefOf(link))
    }, { capture: true, passive: true })
  }

  return {
    provide: {
      prefetching: (path: string) => prefetches.get(path)
    }
  }
})
