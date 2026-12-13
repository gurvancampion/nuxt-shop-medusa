/**
 * Keeps a page out of the CDN and the browser cache, like one rendered while a request it can do without failed: the
 * next visit asks again rather than an hour of a page with a hole in it
 */
export const skipPageCache = () => {
  if (!import.meta.server) return

  const response = useRequestEvent()?.node.res

  response?.setHeader('cache-control', 'no-store')
  response?.removeHeader('cdn-cache-control')
}

/**
 * A listing page's products in the page's market: the page in the URL, with its sort, and the pages loaded below or
 * above it, see `useLoadMore`. The URL's query is part of the data's key, so each sort and page is loaded once and a
 * navigation that fails can't leave the products of the previous URL in place. A backend that fails or doesn't answer
 * in time gives the error page. A page past the last one is a 404.
 * Built without a backend, every listing is empty
 */
export const useListing = async (options: {
  /** What is listed, like `men/tops` or `all`, which keys its data in the market */
  key: MaybeRefOrGetter<string>
  /** Which products, see `ListingScope`. Every product when missing */
  scope: MaybeRefOrGetter<ListingScope | undefined>
  /** The sorts on offer, the default first: `COLLECTION_SORTS` or `SEARCH_SORTS` */
  sorts: readonly ListingSort[]
  /** Whether the URL's `q` is a search term, on the search page */
  search?: boolean
}) => {
  // Every composable is called before the first `await`, which loses the component's context
  const market = useMarket()
  const search = useRouteSearch()
  const { store } = useAppConfig()
  const { t } = useI18n()

  const scope = computed(() => `${market.value.code}-${toValue(options.key)}`)

  const asyncData = useAsyncData(() => `listing-${scope.value}?${search.value}`, async (nuxtApp) => {
    const dataSearch = search.value
    const { sort, page, term } = parseListingParams(dataSearch, options.sorts)

    if (!hasBackend(nuxtApp)) return { dataSearch, listing: { products: [], count: 0, page, pageCount: 1 } satisfies Listing }

    const listing = await withTimeout(signal => loadListing(nuxtApp.$catalog, market.value, {
      scope: toValue(options.scope),
      term: options.search ? term : undefined,
      sort,
      page,
      perPage: store.collection.perPage
    }, { signal }), CATALOG_TIMEOUT)

    return { dataSearch, listing }
  })

  const { data, error, status } = asyncData

  // A new sort or page loads in the browser after setup, so its errors need to reach the error page too
  watch(error, (value) => {
    if (value) showError(toFatalError(value))
  })

  const { nodes: products, range, loading: loadingPage } = useLoadMore({
    scope,
    search: () => data.value?.dataSearch,
    nodes: () => data.value?.listing.products ?? [],
    pageCount: () => data.value?.listing.pageCount
  })

  // Made here for the same reason, it names the URL
  const pastLastPage = notFound(t('error.collection'))

  await asyncData

  if (error.value) throw toFatalError(error.value)

  if (data.value && data.value.listing.page > data.value.listing.pageCount) throw pastLastPage

  return {
    /** The URL query the products on screen were loaded with */
    dataSearch: computed(() => data.value?.dataSearch ?? ''),
    /** The products of every page on screen */
    products,
    /** The pages on screen */
    range,
    /** The page being added above or below, see `useLoadMore` */
    loadingPage,
    /** How many products the whole listing has */
    count: computed(() => data.value?.listing.count),
    pending: computed(() => status.value === 'pending')
  }
}
