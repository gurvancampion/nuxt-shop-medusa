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
 * The page of a collection listing its canonical, `og:url` and `hreflang` URLs keep, see `app.vue`, with the path it was
 * rendered for. Set by `useListing`, only for a later page of the listing in its default order without filters, the
 * page it rendered: any other `page` in the URL, and any other page of the store, gets the URL without a query
 */
export const useCanonicalPage = () => useState<{ path: string, page: number } | undefined>('canonical-page', () => undefined)

/**
 * A listing page's products in the page's market: the page in the URL, with its sort and filters, and the pages loaded
 * below or above it, see `useLoadMore`, with the counts of its filter values. The URL's query is part of the data's
 * key, so each sort, filter and page is loaded once and a navigation that fails can't leave the products of the previous
 * URL in place. A backend that fails or doesn't answer in time gives the error page. A page past the last one is a 404,
 * on the server and in the browser.
 * Built without a backend, every listing is empty, and its filters show only the applied values, without counts
 */
export const useListing = async (options: {
  /** What is listed, like `men/tops` or `all`, which keys its data in the market */
  key: MaybeRefOrGetter<string>
  /** Which products, see `ListingScope`. Every product when missing */
  scope: MaybeRefOrGetter<ListingScope | undefined>
  /** The sorts on offer, the default first: `COLLECTION_SORTS` or `SEARCH_SORTS` */
  sorts: readonly ListingSort[]
  /**
   * Whether the URL's `q` is a search term, on the search page. Without one, the page lists nothing and sends no search
   */
  search?: boolean
  /**
   * The types the type filter offers, in the order of the tabs: the catalog's types, see `catalogSections`. None on a
   * page that lists one type already
   */
  types?: MaybeRefOrGetter<CatalogEntry[] | undefined>
}) => {
  // Every composable is called before the first `await`, which loses the component's context
  const market = useMarket()
  const search = useRouteSearch()
  const { store } = useAppConfig()
  const { t } = useI18n()
  const route = useRoute()
  const canonicalPage = useCanonicalPage()

  // A navigation in the browser loads its data after setup, so the 404 is built from what setup took, for the URL of
  // the data
  const pastLastPage = () => createError({
    status: 404,
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.collection'),
    fatal: true
  })

  const scope = computed(() => `${market.value.code}-${toValue(options.key)}`)

  const asyncData = useAsyncData(() => `listing-${scope.value}?${search.value}`, async (nuxtApp) => {
    const dataSearch = search.value
    const { sort, page, term } = parseListingParams(dataSearch, options.sorts)
    const filters = parseListingFilters(dataSearch)

    // The search page reads its term from the URL, the other listings ignore it
    const searchTerm = options.search ? term : undefined

    try {
      // The search page without a term lists nothing, it asks for one
      if (!hasBackend(nuxtApp) || (options.search && !searchTerm)) {
        assertListingPage(page, 1)

        return { dataSearch, term: searchTerm, listing: { products: [], count: 0, page, pageCount: 1 } satisfies Listing }
      }

      const listing = await withTimeout(signal => loadListing(nuxtApp.$catalog, market.value, {
        scope: toValue(options.scope),
        filters,
        facets: store.filters.facets,
        term: searchTerm,
        sort,
        page,
        perPage: store.collection.perPage
      }, { signal }), CATALOG_TIMEOUT)

      return { dataSearch, term: searchTerm, listing }
    } catch (error) {
      // An error rather than data, so the server's render and a navigation in the browser both end on the 404, also
      // when the listing has fewer pages than when its link was made
      throw error instanceof ListingPageNotFoundError ? pastLastPage() : error
    }
  })

  const { data, error, status } = asyncData

  // A new sort or page loads in the browser after setup, so its errors, like a page past the last one, need to reach
  // the error page too
  watch(error, (value) => {
    if (value) showError(toFatalError(value))
  })

  const { nodes: products, range, loading: loadingPage } = useLoadMore({
    scope,
    search: () => data.value?.dataSearch,
    nodes: () => data.value?.listing.products ?? [],
    pageCount: () => data.value?.listing.pageCount
  })

  // The labels of the filters, loaded beside the listing: the catalog is already there, the page loaded it first. None
  // on the search page without a term, which has no filters
  const listing = () => !options.search || !!parseListingParams(search.value, options.sorts).term
  const { data: catalog } = useCatalog({ enabled: listing })
  const tags = useProductTags({ enabled: listing })

  // A later page of a collection listing is a page of its own for search engines, so its URLs for them keep its
  // number. A sort or a filter shows the same products as the listing, so its URLs are the listing's first page. Search
  // results aren't for search engines, see `robots`. Read from what was rendered, so it can't disagree with the page
  const renderedPage = () => {
    const listing = data.value?.listing

    if (options.search || !listing || listing.page < 2 || listing.page > listing.pageCount) return

    const dataSearch = data.value!.dataSearch

    if (parseListingParams(dataSearch, options.sorts).sort !== options.sorts[0]) return
    if (appliedFilterGroups(parseListingFilters(dataSearch)).length) return

    return listing.page
  }

  const setCanonicalPage = () => {
    const page = renderedPage()

    canonicalPage.value = page ? { path: route.path, page } : undefined
  }

  // In the browser, each new page or sort as it loads. The server sets it once, below, its watchers don't run again
  watch(data, setCanonicalPage)

  await Promise.all([asyncData, tags])

  if (error.value) throw toFatalError(error.value)

  setCanonicalPage()

  // Without the tags' labels, the tag filter is missing: shown, not cached
  if (tags.error.value) skipPageCache()

  const labels = computed(() => filterLabels(catalog.value, tags.data.value))

  return {
    /** The URL query the products on screen were loaded with */
    dataSearch: computed(() => data.value?.dataSearch ?? ''),
    /**
     * The search term the products on screen were found with, see `normalizeSearchTerm`. Missing on a listing, and on
     * the search page without a term, which lists nothing
     */
    term: computed(() => data.value?.term),
    /** The products of every page on screen */
    products,
    /** The pages on screen */
    range,
    /** The page being added above or below, see `useLoadMore` */
    loadingPage,
    /** How many products the whole listing has */
    count: computed(() => data.value?.listing.count),
    /** What the filter panel shows besides the URL, see `useFilterGroups` */
    filters: computed<ListingFilterData>(() => ({
      facets: data.value?.listing.facets,
      types: (toValue(options.types) ?? []).map(type => ({ id: type.id, title: type.title })),
      labels: labels.value,
      currencyCode: market.value.currencyCode
    })),
    pending: computed(() => status.value === 'pending')
  }
}
