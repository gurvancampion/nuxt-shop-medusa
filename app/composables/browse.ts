import type { ProductFilter } from '@shopify/hydrogen'

import { formatMoney, getFilterRemovalUrl, getSearchResultUrl, getSortByValue, isFilterInputActive, parseCollectionParams, serializeCollectionParams } from '@shopify/hydrogen'
import { useCollection } from '@shopify/hydrogen/vue'

export interface BrowseOptions {
  filters: FilterFieldsFragment[]
  currencyCode?: string
  sortOptions: Array<{ label: string, value: string }>
  defaultSort: string
  term?: string
}

// The department and type helpers (`departmentHandles`, `useCollectionTypes`, `sortByMenu`, `useDepartmentTags`,
// `departmentLinks`, `useStoreCollections`) are ported to Medusa in `shared/utils/catalog.ts` and
// `app/composables/catalog.ts`

/** The query parameter the filters form submits for a filter value, from the value's `input` */
export const filterParam = (input: string) => {
  try {
    const [entry] = serializeCollectionParams({ filters: [JSON.parse(input) as ProductFilter], sortKey: undefined, reverse: false })

    return entry && { name: entry[0], value: entry[1] }
  } catch {
    return undefined
  }
}

export const useRouteSearch = () => {
  const route = useRoute()

  return computed(() => collectionSearch(route.fullPath))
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
