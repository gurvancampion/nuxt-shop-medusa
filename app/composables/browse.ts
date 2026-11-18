import type { ProductFilter } from '@shopify/hydrogen'

import { formatMoney, getFilterRemovalUrl, getSearchResultUrl, getSortByValue, isFilterInputActive, normalizeCollectionSearch, parseCollectionParams } from '@shopify/hydrogen'
import { useCollection } from '@shopify/hydrogen/vue'
import { parseURL } from 'ufo'

export interface BrowseOptions {
  filters: FilterFieldsFragment[]
  currencyCode?: string
  sortOptions: Array<{ label: string, value: string }>
  defaultSort: string
  term?: string
}

interface CollectionLink {
  handle: string
  title: string
}

/** The collections linked from the main menu, like Men or Women, which the other collections subdivide */
export const departmentHandles = (menu?: MenuItem[] | null) =>
  new Set((menu ?? []).flatMap(item => item.kind === 'collection' && item.handle ? [item.handle] : []))

/**
 * The collections that subdivide departments, like Tops or Shoes: every collection that is neither a department
 * nor listed in `shopify.collection.hidden`. A product belongs to one when it is tagged with its handle,
 * the way mock.shop tags its catalog.
 */
export const useCollectionTypes = (
  collections: MaybeRefOrGetter<CollectionLink[] | null | undefined>,
  menu: MaybeRefOrGetter<MenuItem[] | null | undefined>
) => {
  const { shopify: { collection: { hidden } } } = useAppConfig()

  return computed(() => {
    const departments = departmentHandles(toValue(menu))

    return (toValue(collections) ?? []).filter(collection => !departments.has(collection.handle) && !hidden.includes(collection.handle))
  })
}

/**
 * The tags a department's products carry, which tell what types it has, like Shoes in Men but not in Women.
 * Stores with a tag filter in Search & Discovery list them in the filter values, so one product is enough.
 * Otherwise, like on mock.shop, they are read from up to 250 products. Without a handle nothing is fetched.
 */
export const useDepartmentTags = (handle: MaybeRefOrGetter<string | undefined>, options: { lazy?: boolean } = {}) => {
  const { params: localization } = useLocalization()
  const storefront = useStorefront()

  return useAsyncData(localizedKey('department-tags', () => toValue(handle) ?? 'none'), async () => {
    const value = toValue(handle)

    if (!value) return []

    const variables = { handle: value, ...localization.value }

    const { data } = await storefront.request(`#graphql
      query FetchDepartmentFilters($handle: String!, $language: LanguageCode, $country: CountryCode)
      @inContext(language: $language, country: $country) {
        collection(handle: $handle) {
          products(first: 1) {
            filters {
              id
              values {
                input
              }
            }
          }
        }
      }
    `, { variables, cache: 'long' })

    const tagFilter = data?.collection?.products.filters.find(filter => filter.id === 'filter.p.tag')

    if (tagFilter) return tagFilter.values.flatMap(item => (JSON.parse(String(item.input)) as { tag?: string }).tag ?? [])

    const { data: tagged } = await storefront.request(`#graphql
      query FetchDepartmentTags($handle: String!, $language: LanguageCode, $country: CountryCode)
      @inContext(language: $language, country: $country) {
        collection(handle: $handle) {
          products(first: 250) {
            nodes {
              tags
            }
          }
        }
      }
    `, { variables, cache: 'long' })

    return [...new Set(tagged?.collection?.products.nodes.flatMap(product => product.tags))]
  }, {
    lazy: options.lazy,
    getCachedData: keepCachedData,
    watch: [() => toValue(handle)]
  })
}

/**
 * The sub-items of a department: its children in the main menu when the merchant nested some,
 * otherwise the types its products are tagged with
 */
export const departmentLinks = (item: MenuItem, types: CollectionLink[], tags: string[] | null | undefined, localePath: (path: string) => string) => item.children.length
  ? item.children.map(child => ({ label: child.label, to: child.to }))
  : types
      .filter(type => type.handle !== item.handle && tags?.includes(type.handle))
      .map(type => ({ label: type.title, to: `${localePath(`/collections/${item.handle}`)}/${type.handle}`, handle: type.handle }))

/** Every collection of the store with its title, shared by the category tabs and the collection pages */
export const useStoreCollections = async () => {
  const { params: localization } = useLocalization()

  return await useStorefrontData(localizedKey('store-collections'), `#graphql
    query FetchStoreCollections($language: LanguageCode, $country: CountryCode)
    @inContext(language: $language, country: $country) {
      collections(first: 50) {
        nodes {
          handle
          title
        }
      }
    }
  `, {
    variables: localization,
    transform: data => data.collections.nodes,
    cache: 'long'
  })
}

export const useRouteSearch = () => {
  const route = useRoute()

  return computed(() => normalizeCollectionSearch(parseURL(route.fullPath).search))
}

/**
 * The number of products of a collection page. The Storefront API has no total, so it is known when every product
 * fits on one page, or from the availability filter count when exactly one availability value is applied.
 * Summing both values would count twice a product that has variants in and out of stock.
 */
export const getResultCount = (options: {
  dataSearch: string
  filters?: FilterFieldsFragment[]
  pageInfo?: { hasNextPage: boolean, hasPreviousPage: boolean }
  length: number
}) => {
  const availability = options.filters?.find(filter => filter.id === 'filter.v.availability')

  const { filters } = parseCollectionParams(new URLSearchParams(options.dataSearch))
  const active = availability?.values.filter(value => isFilterInputActive(filters, value.input)) ?? []

  if (active.length === 1) return active[0]!.count

  if (options.pageInfo && !options.pageInfo.hasNextPage && !options.pageInfo.hasPreviousPage) return options.length
}

/**
 * The applied filters as removable chips and the current sort, shared by the toolbar and the filters drawer.
 * It reads the collection store, so call it inside a `CollectionProvider`.
 */
export const useBrowseState = (options: BrowseOptions) => {
  const route = useRoute()
  const search = useRouteSearch()
  const { locale, t } = useI18n()

  const state = useCollection()

  const sort = computed(() => state.value.sortKey ? getSortByValue(state.value.sortKey, state.value.reverse) : options.defaultSort)

  const sortLabel = computed(() => options.sortOptions.find(option => option.value === sort.value)?.label ?? options.sortOptions[0]?.label)

  const clearPath = computed(() => options.term ? getSearchResultUrl({ baseUrl: route.path, term: options.term }) : route.path)

  const money = (amount: number) => options.currencyCode
    ? formatMoney({ amount: String(amount), currencyCode: options.currencyCode }, { locale: locale.value }).toString()
    : String(amount)

  const label = (filter: ProductFilter) => {
    if (filter.price) {
      const { min, max } = filter.price

      if (min !== undefined && min !== null && max !== undefined && max !== null) return t('filters.price.range', { min: money(min), max: money(max) })
      if (min !== undefined && min !== null) return t('filters.price.from', { min: money(min) })
      if (max !== undefined && max !== null) return t('filters.price.upTo', { max: money(max) })
    }

    const value = options.filters.flatMap(group => group.values).find(value => isFilterInputActive([filter], value.input))

    return value?.label ?? t('filters.active')
  }

  const chips = computed(() => state.value.filters.map((filter) => {
    const removal = getFilterRemovalUrl(new URLSearchParams(search.value), filter)

    return {
      key: JSON.stringify(filter),
      label: label(filter),
      to: removal === '?' ? route.path : `${route.path}${removal}`
    }
  }))

  return {
    state,
    sort,
    sortLabel,
    chips,
    clearPath
  }
}
