import { parseURL } from 'ufo'

/** A sort on offer, see `useSortOptions` */
export interface SortOption {
  label: string
  value: ListingSort
}

export interface BrowseOptions {
  sortOptions: SortOption[]
  /** The URL query the data on screen was loaded with, without `?`, see `useRouteSearch` */
  dataSearch: string
  /** The search term of the search page, which its forms keep */
  term?: string
}

// The department and type helpers (`departmentHandles`, `useCollectionTypes`, `sortByMenu`, `useDepartmentTags`,
// `departmentLinks`, `useStoreCollections`) are ported to Medusa in `shared/utils/catalog.ts` and
// `app/composables/catalog.ts`

/** The query of the current URL, without `?` or the hash, which the listings are loaded from */
export const useRouteSearch = () => {
  const route = useRoute()

  return computed(() => parseURL(route.fullPath).search.replace(/^\?/, ''))
}

const SORT_LABELS: Record<ListingSort, string> = {
  'collection-default': 'sort.featured',
  'relevance': 'sort.relevance',
  'title-ascending': 'sort.titleAscending',
  'title-descending': 'sort.titleDescending',
  'price-ascending': 'sort.priceAscending',
  'price-descending': 'sort.priceDescending',
  'created-ascending': 'sort.createdAscending',
  'created-descending': 'sort.createdDescending'
}

/** The sorts of `COLLECTION_SORTS` or `SEARCH_SORTS` with their labels, the default first */
export const useSortOptions = (sorts: readonly ListingSort[]) => {
  const { t } = useI18n()

  return computed<SortOption[]>(() => sorts.map(value => ({ label: t(SORT_LABELS[value]), value })))
}

/**
 * Opens the listing at `search`, a URL query without `?`, on the current path. It replaces the current entry when the
 * listing already had a query, so the back button leaves the listing instead of stepping through each sort or filter,
 * and the product page finds the listing it came from in the history, see its breadcrumb
 */
export const useBrowseNavigate = () => {
  const route = useRoute()
  const search = useRouteSearch()

  return (next: string) => navigateTo(next ? `${route.path}?${next}` : route.path, { replace: search.value.length > 0 })
}

/**
 * The sort shown and whether a new sort or filter is loading, shared by the toolbar, the panel and the grid. A new page
 * of the same list, see `useLoadMore`, isn't a new list: the grid stays as it is and only its button waits
 */
export const useBrowseState = (options: BrowseOptions) => {
  const route = useRoute()
  const search = useRouteSearch()

  const defaultSort = computed(() => options.sortOptions[0]?.value)

  // The URL's own sort as soon as it changes, rather than the one of the data, like the form's radio buttons
  const sort = computed(() => {
    const value = route.query[LISTING_PARAMS.sort]

    return options.sortOptions.find(option => option.value === value)?.value ?? defaultSort.value
  })

  const sortLabel = computed(() => options.sortOptions.find(option => option.value === sort.value)?.label)

  const loading = computed(() => listingListSearch(search.value) !== listingListSearch(options.dataSearch))

  // The term alone on the search page, nothing on a listing
  const clearPath = computed(() => options.term ? `${route.path}?${new URLSearchParams({ [LISTING_PARAMS.term]: options.term })}` : route.path)

  return {
    sort,
    sortLabel,
    defaultSort,
    loading,
    clearPath
  }
}

/**
 * Submits a listing's GET form through the router instead of reloading the page, with the same query the browser would
 * send without JavaScript: its fields in order, minus the empty ones, the page and the default sort. A new sort or filter
 * starts from the first page
 */
export const useBrowseForm = (options: { defaultSort: () => ListingSort | undefined }) => {
  const navigate = useBrowseNavigate()

  return async (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement

    event.preventDefault()

    const params = new URLSearchParams()

    for (const [name, value] of new FormData(form, event.submitter)) {
      if (typeof value !== 'string' || !value || name === LISTING_PARAMS.page) continue
      if (name === LISTING_PARAMS.sort && value === options.defaultSort()) continue

      params.append(name, value)
    }

    await navigate(params.toString())
  }
}
