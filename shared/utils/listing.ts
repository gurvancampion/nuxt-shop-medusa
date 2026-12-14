import type { Market } from '../types/market'
import type { Catalog, CatalogEntry, CatalogRequestOptions } from './catalog'
import type { FilterFacetLimits, FilterGroupKey, ListingFacets, ListingFilters } from './filters'
import type { CatalogClient } from './medusa'
import type { ProductCard } from './product'

import { normalizeSearchTerm } from '../search'
import { emptyListingFilters, filterGroupFacet, listingFacets, listingFilterConditions, listingFilterFields, MAX_FILTER_GROUPS, readListingFacets } from './filters'

// The listing loader: which products a collection, category, all-products or search page shows, in which order, and
// how many there are. The search route (`POST /store/search`, see `api/README.md`) decides the products, their order
// and the exact total, then the cards of the page are read from the Store API by id, in the market's region and locale.
// It only takes the catalog client, so the pages (`useCatalogClient()`) and the server routes
// (`useServerCatalogClient(event)`) share it and read the same prices

/**
 * A sort of the listings, the template's `sort_by` value. `collection-default` is "Featured", which is newest first
 * since Medusa keeps no manual order for a collection or a category, and `relevance` is the search page's default
 */
export type ListingSort
  = | 'collection-default'
    | 'relevance'
    | 'title-ascending'
    | 'title-descending'
    | 'price-ascending'
    | 'price-descending'
    | 'created-ascending'
    | 'created-descending'

/** The sorts a collection, category or all-products page offers, its default first */
export const COLLECTION_SORTS: readonly ListingSort[] = [
  'collection-default',
  'title-ascending',
  'title-descending',
  'price-ascending',
  'price-descending',
  'created-ascending',
  'created-descending'
]

/** The sorts the search page offers, its default first */
export const SEARCH_SORTS: readonly ListingSort[] = ['relevance', 'price-ascending', 'price-descending']

/** The query parameters of a listing URL. Filters (`filter.*`) are read by `parseListingFilters`, see `FILTER_PARAMS` */
export const LISTING_PARAMS = {
  sort: 'sort_by',
  page: 'page',
  term: 'q'
} as const

/** What a listing URL asks for, see `parseListingParams` */
export interface ListingParams {
  /** One of the sorts on offer, their first when the URL has none or one that isn't offered */
  sort: ListingSort
  /**
   * From 1. Missing, not written in digits only, or below 1 reads as the first page. Past `MAX_LISTING_PAGE` reads as
   * `Infinity`, past the last page of any listing, which `loadListing` answers without a request, see
   * `ListingPageNotFoundError`
   */
  page: number
  /** The search term, see `normalizeSearchTerm`. Missing when empty or only spaces */
  term?: string
}

/** The most hits the search route returns for one query */
const MAX_TAKE = 100

/**
 * The last page a listing request can ask for: the search route takes a `skip` up to the largest safe integer, which a
 * page past this one could exceed at `MAX_TAKE` products per page. No catalogue has that many pages, so a page past it
 * is a page past the last one without asking
 */
export const MAX_LISTING_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_TAKE)

const readPage = (value: string | null) => {
  if (!value || !/^\d+$/.test(value)) return 1

  const page = Number(value)

  return page > MAX_LISTING_PAGE ? Infinity : Math.max(page, 1)
}

/** The sort, page and search term of a listing URL's query, like `sort_by=price-ascending&page=2` */
export const parseListingParams = (search: URLSearchParams | string, sorts: readonly ListingSort[] = COLLECTION_SORTS): ListingParams => {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  const sort = params.get(LISTING_PARAMS.sort) as ListingSort | null
  const page = params.get(LISTING_PARAMS.page)
  const term = normalizeSearchTerm(params.get(LISTING_PARAMS.term))

  return {
    sort: sort && sorts.includes(sort) ? sort : sorts[0]!,
    page: readPage(page),
    term
  }
}

/**
 * The query of a listing URL on another page, the first page without a `page` parameter. Every other parameter stays,
 * like the sort, the filters and the search term. Without `?` and empty when nothing is left
 */
export const listingPageSearch = (search: string, page: number) => {
  const params = new URLSearchParams(search)

  if (page > 1) params.set(LISTING_PARAMS.page, String(page))
  else params.delete(LISTING_PARAMS.page)

  return params.toString()
}

/**
 * The query of a listing URL without its page, which tells two pages of the same list apart from two lists: a new sort,
 * filter or term starts a new list
 */
export const listingListSearch = (search: string) => listingPageSearch(search, 1)

/** Which products a page lists. Nothing narrows it on the all-products and search pages */
export interface ListingScope {
  /** The products of a collection */
  collectionId?: string
  /**
   * The products in each of these categories: a department, a type, or a department and a type for
   * `/collections/<department>/<type>`
   */
  categoryIds?: string[]
}

/** A filter tree on the search index's fields, see `POST /store/search` and `api/README.md` */
export type SearchFilters = Record<string, unknown>

export interface ListingRequest {
  /** Which products: a collection, categories, or every product when missing */
  scope?: ListingScope
  /**
   * The filters of the URL as `parseListingFilters` reads them, whose bounds keep the batch within what the search route
   * takes. ANDed with the scope, which they can't widen. Each group's
   * condition is its own, so `listingSearchQueries` can leave one out for that group's counts
   */
  filters?: ListingFilters
  /**
   * The limits of the value facets, the `store.filters.facets` app config. With them the listing also reads the counts
   * of every filter value and the price bounds, see `Listing.facets`. Without them, only the products and the total
   */
  facets?: FilterFacetLimits
  /**
   * Free text, matched against every searchable field of the index: the titles and descriptions in the store's own
   * language and in each store locale, so a French word finds a French title in every market. Every word must match,
   * the last one as the start of a word, see `searchTermOptions`. Pass it through `normalizeSearchTerm` first
   */
  term?: string
  sort: ListingSort
  /**
   * From 1. Any other page, like one past `MAX_LISTING_PAGE` (the search route would refuse it), `NaN`, 0 or 2.5, is a
   * `ListingPageNotFoundError`, before any request
   */
  page: number
  /** Products per page, from 1 to 100: the search route returns no more for one query */
  perPage: number
}

/** A page of a listing */
export interface Listing {
  /** The cards of the page, in the order of the search route. A product the Store API no longer has is left out */
  products: ProductCard[]
  /** How many products the whole listing has, the search route's exact count */
  count: number
  page: number
  /** How many pages the listing has, at least 1 */
  pageCount: number
  /** The counts of the filter values and the price bounds, when the request asked for `facets` */
  facets?: ListingFacets
}

/**
 * The order of a sort on the index's sortable fields. Prices are the lowest price of the product in the market's
 * currency, the one its card shows. The index has no sortable unique field, so ties are broken by date, then title:
 * without it a product could show on two pages, or on none, as the engine orders ties as it likes. Products without a
 * price in the currency come last both ways. Relevance has no order: the engine ranks by score
 */
export const listingOrder = (sort: ListingSort, currencyCode: string): Record<string, 'ASC' | 'DESC'> | undefined => {
  const price = `min_price_${currencyCode.toLowerCase()}`

  switch (sort) {
    case 'relevance': return undefined
    case 'title-ascending': return { title: 'ASC', created_at: 'DESC' }
    case 'title-descending': return { title: 'DESC', created_at: 'DESC' }
    case 'price-ascending': return { [price]: 'ASC', created_at: 'DESC' }
    case 'price-descending': return { [price]: 'DESC', created_at: 'DESC' }
    case 'created-ascending': return { created_at: 'ASC', title: 'ASC' }
    case 'created-descending':
    case 'collection-default': return { created_at: 'DESC', title: 'ASC' }
  }
}

/**
 * The search filters of a scope: a collection's id, and every category at once with `$contains`. A plain list of
 * categories would match products in any of them
 */
export const listingScopeFilters = (scope: ListingScope = {}): SearchFilters => {
  const categories = scope.categoryIds ?? []

  return {
    ...scope.collectionId && { collection_id: scope.collectionId },
    ...categories.length === 1 && { category_ids: categories[0] },
    ...categories.length > 1 && { category_ids: { $contains: categories } }
  }
}

/**
 * A page a listing doesn't have: past its last page, or no page at all, like one past `MAX_LISTING_PAGE`, `NaN`, 0 or
 * 2.5. A page or a server route answers it with a 404
 */
export class ListingPageNotFoundError extends Error {
  constructor(readonly page: number) {
    super(`The listing has no page ${page}`)
    this.name = 'ListingPageNotFoundError'
  }
}

/**
 * Throws a `ListingPageNotFoundError` unless `page` is one of a listing's pages: from 1 to `pageCount`, and never past
 * `MAX_LISTING_PAGE`. The one rule for a page past the last, before the request and after it
 */
export const assertListingPage = (page: number, pageCount = MAX_LISTING_PAGE) => {
  if (!Number.isInteger(page) || page < 1 || page > Math.min(pageCount, MAX_LISTING_PAGE)) throw new ListingPageNotFoundError(page)
}

/**
 * The search options a term is matched with: every word, the last one as the start of a word (`match_strategy:
 * "last"`), so `hoo` finds the Everyday Hoodie while the shopper types, and a search sent with Enter finds the same.
 * The fields searched and the languages aren't named: the index searches every searchable field, and the PostgreSQL
 * provider refuses query-time locales. Every query of a batch takes them, so the counts match the hits
 */
export const searchTermOptions = (term: string | undefined) => term ? { match_strategy: 'last' as const } : {}

const andFilters = (conditions: SearchFilters[]): SearchFilters => {
  const present = conditions.filter(condition => Object.keys(condition).length)

  return present.length > 1 ? { $and: present } : present[0] ?? {}
}

/**
 * The search route's query for a page of a listing: the products and the exact count, under the scope and every
 * filter. With `request.facets`, it also counts every filter group's values and the price bounds
 */
export const listingSearchQuery = (market: Pick<Market, 'currencyCode' | 'storeLocale'>, request: ListingRequest) =>
  listingSearchQueries(market, request).queries[0]!

/**
 * The search route's queries for a page of a listing, sent in one batch: the products' query, see
 * `listingSearchQuery`, then, with `request.facets`, one count query for each group that has an applied value. A count
 * query keeps the scope and every other group's filter, leaves out its own group's, and asks for no hit and no total,
 * only that group's facet. So a value's count is how many products the listing would have with that value picked too.
 * The search route's own `disjunctive_facets` can't do this: it drops every filter on a faceted field, which would
 * also drop the page's categories with the type filter, and the other options with an option filter, as every option
 * shares one field. At most `MAX_FILTER_GROUPS` groups apply, which keeps the batch within the route's 20 queries
 */
export const listingSearchQueries = (market: Pick<Market, 'currencyCode' | 'storeLocale'>, request: ListingRequest) => {
  assertListingPage(request.page)

  const take = Math.min(Math.max(Math.floor(request.perPage) || 1, 1), MAX_TAKE)
  const scope = listingScopeFilters(request.scope)
  const fields = listingFilterFields(market)
  const applied = request.filters ? listingFilterConditions(request.filters, fields).slice(0, MAX_FILTER_GROUPS) : []
  const order = listingOrder(request.sort, market.currencyCode)
  const term = request.term ? { q: request.term } : {}
  const matching = searchTermOptions(request.term)

  const filtersWithout = (group?: FilterGroupKey) => ({
    ...andFilters([scope, ...applied.filter(entry => entry.group !== group).map(entry => entry.condition)]),
    ...term
  })

  const hits = {
    entity: 'product',
    filters: filtersWithout(),
    pagination: { skip: (request.page - 1) * take, take, ...order && { order } },
    search_options: {
      ...matching,
      count: 'exact' as const,
      ...request.facets && { facets: listingFacets(fields, request.facets) }
    }
  }

  const limits = request.facets
  const counts = limits
    ? applied.map(({ group }) => ({
        group,
        query: {
          entity: 'product',
          filters: filtersWithout(group),
          pagination: { take: 0 },
          search_options: { ...matching, count: 'none' as const, facets: [filterGroupFacet(group, fields, limits)] }
        }
      }))
    : []

  return {
    fields,
    take,
    /** The products' query first, then the count queries in the order of `groups` */
    queries: [hits, ...counts.map(count => count.query)],
    groups: counts.map(count => count.group)
  }
}

/** A query of the search route, like `listingSearchQuery`'s */
export type SearchQuery = Record<string, unknown>

/** A query's answer: the ids of the products in order, the facets it asked for and the total */
export interface SearchResult {
  hits: { id: string }[]
  facets?: Record<string, { type: string, values?: { value: string, count: number }[], min?: number, max?: number, count?: number }>
  /** `count` is `null` for a query sent with `count: 'none'` */
  metadata: { skip: number, take: number, count: number | null }
}

/** Sends queries to the search route in one request, 20 at most, and gives their results in the same order */
export const searchProducts = async (client: CatalogClient, queries: SearchQuery[], { signal }: CatalogRequestOptions = {}) => {
  const { results } = await client.client.fetch<{ results: SearchResult[] }>('/store/search', {
    method: 'POST',
    body: { queries },
    signal
  })

  return results
}

/**
 * A page of a listing in a market: one search request for the products, the count and the filters' counts (a batch,
 * see `listingSearchQueries`), then one product request for the cards of the hits, none when there are no hits.
 * A page the listing doesn't have is a `ListingPageNotFoundError`: without any request when no listing can have it,
 * like one past `MAX_LISTING_PAGE`, after the search when it is past the last page
 */
export const loadListing = async (client: CatalogClient, market: Market, request: ListingRequest, { signal }: CatalogRequestOptions = {}): Promise<Listing> => {
  const { queries, groups, fields, take } = listingSearchQueries(market, request)
  const [result, ...countResults] = await searchProducts(client, queries, { signal })
  const count = result?.metadata.count ?? 0
  const pageCount = Math.max(1, Math.ceil(count / take))

  assertListingPage(request.page, pageCount)

  return {
    products: await loadProductCards(client, market, { id: result?.hits.map(hit => hit.id) ?? [] }, { signal }),
    count,
    page: request.page,
    pageCount,
    ...request.facets && {
      facets: readListingFacets({
        filters: request.filters ?? emptyListingFilters(),
        fields,
        limits: request.facets,
        hits: result?.facets,
        groups: new Map(groups.map((group, index) => [group, countResults[index]?.facets]))
      })
    }
  }
}

/**
 * What `/collections/<handle>` and `/collections/<handle>/<type>` list, `undefined` when there is no such listing:
 * - `handle` is a collection when one has it, else a category: a department, a type or a nested category
 * - `type` must be one of the types, see `catalogSections`, other than `handle`: the products in both
 */
export const resolveListing = (catalog: Catalog | null | undefined, types: CatalogEntry[], handle: string, typeHandle?: string) => {
  const entry = findCatalogEntry(catalog, handle)
  const type = typeHandle ? types.find(type => type.handle === typeHandle) : undefined

  if (!entry || (typeHandle && (!type || type.id === entry.id))) return

  const scope: ListingScope = entry.kind === 'collection'
    ? { collectionId: entry.id, ...type && { categoryIds: [type.id] } }
    : { categoryIds: type ? [entry.id, type.id] : [entry.id] }

  return { entry, type, scope }
}
