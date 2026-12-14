import type { Market } from '../types/market'

import { LISTING_PARAMS } from './listing'

// The filters of the listings and the search page: their URL parameters, what a URL asks for, the conditions on the
// search index's fields (see `api/README.md`) and the counts of each value. `loadListing` sends them with the products'
// query, see `listingSearchQueries`. In `shared/` so the server routes read a listing URL the same way

/**
 * The query parameters of the filters, in the template's `filter.*` shape, which the `robots.txt` rules know:
 * - `filter.p.product_type=<category id>`: a type, like Tops. Several are any of them
 * - `filter.p.tag=<tag id>`: a tag. Several are any of them
 * - `filter.v.option.<option title>=<value>`: an option value in the market's language, like
 *   `filter.v.option.Size=M`. Several values of one option are any of them, several options all of them
 * - `filter.v.price.gte` and `filter.v.price.lte`: the lowest price of a product in the market's currency, in major
 *   units like `19.99`
 * - `filter.p.on_sale=1`: products whose card shows a crossed-out price
 *
 * Different groups are all of them, and none can widen the page's own scope
 */
export const FILTER_PARAMS = {
  type: 'filter.p.product_type',
  tag: 'filter.p.tag',
  /** Followed by the option's title, like `filter.v.option.Size` */
  option: 'filter.v.option.',
  priceMin: 'filter.v.price.gte',
  priceMax: 'filter.v.price.lte',
  onSale: 'filter.p.on_sale'
} as const

/**
 * The most values a URL can apply at once, types, tags and option values together, the longest value or option title
 * in characters, and the most bytes all of them take in the search request, each as the JSON string the index matches,
 * like `"Size:M"`. The others are ignored: every count query repeats the other groups' values, up to 20 queries, and the
 * search route refuses a request body past 100 KB. 3,500 bytes repeated 20 times stay under 75 KB, with room for the
 * facets and the scope, whatever the values hold: quotes take two bytes in JSON, other characters up to four in UTF-8
 */
export const MAX_FILTER_VALUES = 20
export const MAX_FILTER_VALUE_LENGTH = 100
export const MAX_FILTER_BYTES = 3500

/**
 * The most groups a URL can apply at once: the search route takes 20 queries per request, the products' query and one
 * count query per applied group, see `listingSearchQueries`. A group past it is ignored, in the order of the URL
 */
export const MAX_FILTER_GROUPS = 19

/** The values of one option a listing is filtered on, like Size: S or M */
export interface ListingOptionFilter {
  /** The option's title in the market's language, like `Taille` */
  title: string
  values: string[]
}

/** What a listing URL filters on, see `parseListingFilters` */
export interface ListingFilters {
  /** Type category ids, any of them */
  types: string[]
  /** Tag ids, any of them */
  tags: string[]
  /** Option values, any of one option's values and all of the options, in the order of the URL */
  options: ListingOptionFilter[]
  /** The lowest price of a product in the market's currency, in major units, from `min` to `max` included */
  price: { min?: number, max?: number }
  /** Only products on sale in the market's currency */
  onSale: boolean
}

/** A filter group of a listing: `type`, `tag`, `price`, `onSale`, or `option:<title>` for each option */
export type FilterGroupKey = 'type' | 'tag' | 'price' | 'onSale' | `option:${string}`

export const optionGroupKey = (title: string): FilterGroupKey => `option:${title}`

export const emptyListingFilters = (): ListingFilters => ({ types: [], tags: [], options: [], price: {}, onSale: false })

/** Whether a listing URL filters on anything */
export const hasListingFilters = (filters: ListingFilters) => appliedFilterGroups(filters).length > 0

/** The groups a listing is filtered on, in the order the count queries go in */
export const appliedFilterGroups = (filters: ListingFilters): FilterGroupKey[] => [
  ...filters.types.length ? ['type' as const] : [],
  ...filters.tags.length ? ['tag' as const] : [],
  ...filters.options.map(option => optionGroupKey(option.title)),
  ...filters.price.min !== undefined || filters.price.max !== undefined ? ['price' as const] : [],
  ...filters.onSale ? ['onSale' as const] : []
]

// Control characters can't be stored in the index, which answers an error for them
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/

const readText = (value: string) => {
  const text = value.trim()

  return text && text.length <= MAX_FILTER_VALUE_LENGTH && !CONTROL.test(text) ? text : undefined
}

const encoder = new TextEncoder()

/** The bytes a value takes in the search request's JSON body */
const jsonBytes = (value: string) => encoder.encode(JSON.stringify(value)).length

// Digits with an optional decimal part, like the price fields send: `1e3`, `-5`, `Infinity` or `1,5` are no price
const readPrice = (value: string | null) => value !== null && /^\d{1,12}(?:\.\d{1,6})?$/.test(value.trim()) ? Number(value.trim()) : undefined

/**
 * The filters of a listing URL's query, see `FILTER_PARAMS`. Nothing in the URL can make the search route fail, so a
 * value that can't be read is ignored rather than answered with an error:
 * - another `filter.*` parameter, an empty value, a value or option title longer than `MAX_FILTER_VALUE_LENGTH` or with
 *   a control character, an option title with a colon (the index splits `<title>:<value>` on the first one)
 * - values past `MAX_FILTER_VALUES` or `MAX_FILTER_BYTES`, groups past `MAX_FILTER_GROUPS`, a value given twice
 * - a price that isn't a number written in digits, like `1e3` or `-5`. The first `gte` and `lte` count, and a range
 *   whose minimum is above its maximum is read the other way round. The price counts as a group where the first of
 *   the two is
 * - `filter.p.on_sale` other than `1` or `true`
 *
 * A type, tag or option value that doesn't exist is applied as asked: the listing is empty, and its chip can remove it
 */
export const parseListingFilters = (search: URLSearchParams | string): ListingFilters => {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  const filters = emptyListingFilters()
  let values = 0
  let bytes = 0
  let priceRead = false

  // A new group only when it stays under the cap, counting the groups already read
  const canOpen = (open: boolean) => open || appliedFilterGroups(filters).length < MAX_FILTER_GROUPS

  // `prefix` is an option's `<title>:`, which the index value starts with
  const add = (list: string[], raw: string, open: boolean, prefix = '') => {
    const value = readText(raw)

    if (!value || list.includes(value) || values >= MAX_FILTER_VALUES || !canOpen(open)) return

    const size = jsonBytes(`${prefix}${value}`)

    if (bytes + size > MAX_FILTER_BYTES) return

    list.push(value)
    values++
    bytes += size
  }

  for (const [name, raw] of params) {
    if (name === FILTER_PARAMS.type) {
      add(filters.types, raw, filters.types.length > 0)
    } else if (name === FILTER_PARAMS.tag) {
      add(filters.tags, raw, filters.tags.length > 0)
    } else if (name.startsWith(FILTER_PARAMS.option)) {
      const title = readText(name.slice(FILTER_PARAMS.option.length))

      if (!title || title.includes(':')) continue

      const option = filters.options.find(option => option.title === title)

      if (option) {
        add(option.values, raw, true, `${title}:`)
      } else if (canOpen(false)) {
        const created = { title, values: [] }

        add(created.values, raw, true, `${title}:`)

        if (created.values.length) filters.options.push(created)
      }
    } else if (name === FILTER_PARAMS.onSale) {
      if ((raw === '1' || raw === 'true') && canOpen(filters.onSale)) filters.onSale = true
    } else if ((name === FILTER_PARAMS.priceMin || name === FILTER_PARAMS.priceMax) && !priceRead) {
      priceRead = true

      let min = readPrice(params.get(FILTER_PARAMS.priceMin))
      let max = readPrice(params.get(FILTER_PARAMS.priceMax))

      if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min]

      if ((min !== undefined || max !== undefined) && canOpen(false)) filters.price = { min, max }
    }
  }

  return filters
}

/** The query parameters of filters, in `FILTER_PARAMS` order */
export const listingFilterParams = (filters: ListingFilters): [string, string][] => [
  ...filters.types.map(id => [FILTER_PARAMS.type, id] as [string, string]),
  ...filters.options.flatMap(option => option.values.map(value => [`${FILTER_PARAMS.option}${option.title}`, value] as [string, string])),
  ...filters.tags.map(id => [FILTER_PARAMS.tag, id] as [string, string]),
  ...filters.price.min !== undefined ? [[FILTER_PARAMS.priceMin, String(filters.price.min)] as [string, string]] : [],
  ...filters.price.max !== undefined ? [[FILTER_PARAMS.priceMax, String(filters.price.max)] as [string, string]] : [],
  ...filters.onSale ? [[FILTER_PARAMS.onSale, '1'] as [string, string]] : []
]

/** Whether a query parameter is a filter's */
export const isFilterParam = (name: string) => name.startsWith('filter.')

/** `fr-FR` as in the index's field names, `fr_fr` */
const indexLocaleKey = (locale: string) => locale.toLowerCase().replace(/-/g, '_')

/**
 * The index fields the filters of a market read, see `api/README.md`. Option values are text in the market's store
 * locale, and `option_values` when the store has none. Prices are in its currency
 */
export const listingFilterFields = (market: Pick<Market, 'currencyCode' | 'storeLocale'>) => {
  const currency = market.currencyCode.toLowerCase()

  return {
    categories: 'category_ids',
    tags: 'tag_ids',
    options: market.storeLocale ? `option_values_${indexLocaleKey(market.storeLocale)}` : 'option_values',
    price: `min_price_${currency}`,
    onSale: `on_sale_${currency}`
  }
}

type FilterFields = ReturnType<typeof listingFilterFields>

/** The condition of each applied group on the index's fields */
export const listingFilterConditions = (filters: ListingFilters, fields: FilterFields): { group: FilterGroupKey, condition: Record<string, unknown> }[] => [
  ...filters.types.length ? [{ group: 'type' as const, condition: { [fields.categories]: { $in: filters.types } } }] : [],
  ...filters.tags.length ? [{ group: 'tag' as const, condition: { [fields.tags]: { $in: filters.tags } } }] : [],
  // Every option is in one field, so each one is its own condition: any of its values, and all of the options
  ...filters.options.map(option => ({
    group: optionGroupKey(option.title),
    condition: { [fields.options]: { $in: option.values.map(value => `${option.title}:${value}`) } }
  })),
  ...filters.price.min !== undefined || filters.price.max !== undefined
    ? [{
        group: 'price' as const,
        condition: {
          [fields.price]: {
            ...filters.price.min !== undefined && { $gte: filters.price.min },
            ...filters.price.max !== undefined && { $lte: filters.price.max }
          }
        }
      }]
    : [],
  ...filters.onSale ? [{ group: 'onSale' as const, condition: { [fields.onSale]: true } }] : []
]

/**
 * How many values each value facet asks for, the `store.filters.facets` app config. Without a limit the search index
 * returns 10. Each must cover every value its field can have in a listing, or the rarest ones are left out:
 * - `categories`: every category a listing's products are in, departments and nested categories too
 * - `tags`: every tag
 * - `options`: the values of every option together, in the market's language
 * - `onSale`: `true` and `false`
 */
export interface FilterFacetLimits {
  categories: number
  tags: number
  options: number
  onSale: number
}

const facetLimit = (limit: number) => Math.max(1, Math.floor(limit) || 1)

/** The facet a group's values are counted with, and the price statistics */
export const filterGroupFacet = (group: FilterGroupKey, fields: FilterFields, limits: FilterFacetLimits) => {
  if (group === 'price') return { field: fields.price, type: 'stats' as const }
  if (group === 'type') return { field: fields.categories, type: 'value' as const, limit: facetLimit(limits.categories) }
  if (group === 'tag') return { field: fields.tags, type: 'value' as const, limit: facetLimit(limits.tags) }
  if (group === 'onSale') return { field: fields.onSale, type: 'value' as const, limit: facetLimit(limits.onSale) }

  return { field: fields.options, type: 'value' as const, limit: facetLimit(limits.options) }
}

/** Every facet a listing reads, each field once: options share one */
export const listingFacets = (fields: FilterFields, limits: FilterFacetLimits) =>
  (['type', 'tag', optionGroupKey(''), 'price', 'onSale'] as FilterGroupKey[]).map(group => filterGroupFacet(group, fields, limits))

/** A value facet's counts: products per value, and whether it holds every value, under its limit */
export interface FacetCounts {
  counts: Record<string, number>
  /** `false` when the facet returned as many values as its limit, so a value missing from it may still have products */
  complete: boolean
}

/**
 * The counts of the filter values of a listing. Each group's counts leave out that group's own values and keep every
 * other filter and the page's scope: "how many products if I also pick this one"
 */
export interface ListingFacets {
  /** Products per category id, every category of the products: the type group keeps the types it offers */
  categories: FacetCounts
  /** Products per tag id */
  tags: FacetCounts
  /** Per option title, products per value, like `{ Size: { counts: { S: 3 } } }` */
  options: Record<string, FacetCounts>
  /** Products on sale */
  onSale: number
  /**
   * The lowest and highest product price in the market's currency, the price filter's hints. Missing when no product
   * has a price in it
   */
  price?: { min: number, max: number }
}

interface FacetResult {
  type: string
  values?: { value: string, count: number }[]
  min?: number
  max?: number
  count?: number
}

const toCounts = (facet: FacetResult | undefined, limit: number, keep: (value: string) => string | undefined = value => value): FacetCounts => {
  const values = facet?.values ?? []
  const counts: Record<string, number> = {}

  for (const { value, count } of values) {
    const key = keep(value)

    if (key !== undefined) counts[key] = count
  }

  return { counts, complete: values.length < facetLimit(limit) }
}

/** `Size:M` as `['Size', 'M']`, on the first colon */
const splitOptionValue = (value: string) => {
  const colon = value.indexOf(':')

  return colon > 0 ? [value.slice(0, colon), value.slice(colon + 1)] as const : undefined
}

/**
 * The counts of every group, from the facets of the products' query and of each applied group's count query, see
 * `listingSearchQueries`. A group with an applied value reads its own count query, every other group the products' one
 */
export const readListingFacets = (options: {
  filters: ListingFilters
  fields: FilterFields
  limits: FilterFacetLimits
  /** The facets of the products' query */
  hits: Record<string, FacetResult> | undefined
  /** The facets of each applied group's count query */
  groups: Map<FilterGroupKey, Record<string, FacetResult> | undefined>
}): ListingFacets => {
  const { fields, limits, hits, groups } = options

  const facetsOf = (group: FilterGroupKey) => groups.has(group) ? groups.get(group) : hits

  // Every option without an applied value from the products' query, each applied one from its own count query
  const optionCounts: Record<string, FacetCounts> = {}
  const complete = (hits?.[fields.options]?.values?.length ?? 0) < facetLimit(limits.options)

  for (const { value, count } of hits?.[fields.options]?.values ?? []) {
    const split = splitOptionValue(value)

    if (!split || groups.has(optionGroupKey(split[0]))) continue

    const entry = optionCounts[split[0]] ??= { counts: {}, complete }

    entry.counts[split[1]] = count
  }

  for (const option of options.filters.options) {
    const group = optionGroupKey(option.title)

    optionCounts[option.title] = toCounts(groups.get(group)?.[fields.options], limits.options, (value) => {
      const split = splitOptionValue(value)

      return split?.[0] === option.title ? split[1] : undefined
    })
  }

  const stats = facetsOf('price')?.[fields.price]

  return {
    categories: toCounts(facetsOf('type')?.[fields.categories], limits.categories),
    tags: toCounts(facetsOf('tag')?.[fields.tags], limits.tags),
    options: optionCounts,
    onSale: facetsOf('onSale')?.[fields.onSale]?.values?.find(value => value.value === 'true')?.count ?? 0,
    ...stats?.count && typeof stats.min === 'number' && typeof stats.max === 'number' && { price: { min: stats.min, max: stats.max } }
  }
}

/**
 * The query of a listing URL in another market. A type, a tag, on sale, the sort and the search term mean the same
 * there and stay. An option value is text in one language, so it stays only in a market with the same store locale, and
 * a price is an amount in one currency, so it stays only in a market with the same currency. The page goes: another
 * market can list fewer products, and a page past the last one is a 404
 */
export const marketSwitchSearch = (search: string, from: Pick<Market, 'currencyCode' | 'storeLocale'>, to: Pick<Market, 'currencyCode' | 'storeLocale'>) => {
  const params = new URLSearchParams(search)
  const sameText = listingFilterFields(from).options === listingFilterFields(to).options
  const sameCurrency = from.currencyCode.toLowerCase() === to.currencyCode.toLowerCase()
  const kept = [...params].filter(([name]) => {
    if (name === LISTING_PARAMS.page) return false
    if (name.startsWith(FILTER_PARAMS.option)) return sameText
    if (name === FILTER_PARAMS.priceMin || name === FILTER_PARAMS.priceMax) return sameCurrency

    return true
  })

  return new URLSearchParams(kept).toString()
}
