/**
 * The product search index, read by the storefront through `POST /store/search`
 * (allowed in src/api/middlewares.ts).
 *
 * The field names are a contract with the storefront: the search route answers
 * 400 for a field the index does not declare. `<currency>` is a lower-case
 * currency code (`eur`) and `<locale>` a store locale in lower case with an
 * underscore (`fr_fr`).
 *
 * | Field                                     | Use                                        |
 * |-------------------------------------------|--------------------------------------------|
 * | `id`                                      | The hits (the only field a hit returns)    |
 * | `status`, `sales_channel_ids`             | Medusa scopes the route with them          |
 * | `title`, `description`, `*_<locale>`      | Free-text search                           |
 * | `title`, `created_at`                     | Title and date sort                        |
 * | `category_ids`, `tag_ids`                 | Page scope and filters, with value facets  |
 * | `collection_id`                           | Page scope                                 |
 * | `option_values`, `option_values_<locale>` | `<option title>:<value>`, with facets      |
 * | `min_price_<currency>`, `max_price_<…>`   | Price range and sort, with a stats facet   |
 * | `on_sale_<currency>`                      | On-sale filter, with a value facet         |
 *
 * The index holds no display data: the storefront loads the cards from the
 * Store API by id. Prices are per currency, without a region's price rules or
 * taxes.
 */
import type { RemoteQueryFunction, SearchTypes } from '@medusajs/framework/types'
import { defineSearchIndex, graphConsume, graphSeed, QueryContext, search } from '@medusajs/framework/utils'

import { localeKey, SEARCH_CURRENCIES, SEARCH_LOCALES } from '../lib/search-index'

const fields = search.define({
  id: search.keyword().filterable().retrievable(),

  // Read by the search route itself, which narrows every query to published
  // products of the publishable key's sales channels
  status: search.keyword().filterable().retrievable(false),
  sales_channel_ids: search.keyword().array().filterable().retrievable(false),

  // The source text, also used for the title sort
  title: search.text().searchable({ weight: 3 }).sortable().retrievable(false),
  description: search.text().searchable().retrievable(false),
  created_at: search.date().sortable().retrievable(false),

  category_ids: search.keyword().array().filterable().facetable().retrievable(false),
  collection_id: search.keyword().filterable().retrievable(false),
  tag_ids: search.keyword().array().filterable().facetable().retrievable(false),
  option_values: search.keyword().array().filterable().facetable().retrievable(false),

  ...Object.fromEntries(SEARCH_LOCALES.flatMap(locale => [
    [`title_${localeKey(locale)}`, search.text().searchable({ weight: 3 }).retrievable(false)],
    [`description_${localeKey(locale)}`, search.text().searchable().retrievable(false)],
    [`option_values_${localeKey(locale)}`, search.keyword().array().filterable().facetable().retrievable(false)]
  ])),

  ...Object.fromEntries(SEARCH_CURRENCIES.flatMap(currency => [
    [`min_price_${currency}`, search.float().filterable().sortable().facetable({ types: ['stats'] }).retrievable(false)],
    [`max_price_${currency}`, search.float().filterable().sortable().facetable({ types: ['stats'] }).retrievable(false)],
    [`on_sale_${currency}`, search.boolean().filterable().facetable().retrievable(false)]
  ]))
})

interface ProductOptionRow {
  title?: string | null
  values?: ({ value?: string | null } | null)[] | null
}

interface ProductTextRow {
  id: string
  title?: string | null
  description?: string | null
  options?: (ProductOptionRow | null)[] | null
}

interface ProductRow extends ProductTextRow {
  status: string
  created_at: string | Date
  collection?: { id: string } | null
  sales_channels?: ({ id: string } | null)[] | null
  categories?: ({ id: string } | null)[] | null
  tags?: ({ id: string } | null)[] | null
}

interface PricedVariant {
  calculated_price?: {
    calculated_amount?: number | null
    original_amount?: number | null
  } | null
}

// The Translation Module only translates a nested record whose id is selected
const TEXT_FIELDS = ['id', 'title', 'description', 'options.id', 'options.title', 'options.values.id', 'options.values.value']

const ids = (rows: ({ id: string } | null)[] | null | undefined) =>
  (rows ?? []).flatMap(row => row?.id ? [row.id] : [])

/**
 * `<option title>:<value>` for each value the product offers, like `Size:M`.
 * The storefront splits on the first colon.
 */
function toOptionValues(options: ProductTextRow['options']) {
  const values = (options ?? []).flatMap((option) => {
    const title = option?.title?.trim()
    if (!title) return []

    return (option?.values ?? []).flatMap((optionValue) => {
      const value = optionValue?.value?.trim()
      return value ? [`${title}:${value}`] : []
    })
  })

  return [...new Set(values)]
}

/** The product text in each store locale, read through the Translation Module */
async function loadTranslations(productIds: string[], query: RemoteQueryFunction) {
  const byLocale = new Map<string, Map<string, ProductTextRow>>()

  await Promise.all(SEARCH_LOCALES.map(async (locale) => {
    const { data } = await query.graph({
      entity: 'product',
      fields: TEXT_FIELDS,
      filters: { id: productIds }
    }, { locale })

    byLocale.set(locale, new Map((data as ProductTextRow[]).map(product => [product.id, product])))
  }))

  return byLocale
}

/** The variants' calculated prices in each currency, sale price lists included */
async function loadPrices(productIds: string[], query: RemoteQueryFunction) {
  const byCurrency = new Map<string, Map<string, PricedVariant[]>>()

  await Promise.all(SEARCH_CURRENCIES.map(async (currency) => {
    const { data } = await query.graph({
      entity: 'product',
      fields: ['id', 'variants.calculated_price.calculated_amount', 'variants.calculated_price.original_amount'],
      filters: { id: productIds },
      context: { variants: { calculated_price: QueryContext({ currency_code: currency }) } }
    })

    byCurrency.set(currency, new Map((data as { id: string, variants?: PricedVariant[] | null }[])
      .map(product => [product.id, product.variants ?? []])))
  }))

  return byCurrency
}

/**
 * The lowest and highest calculated price of the product's variants. A product
 * card shows the lowest price, crossed out next to its original price when that
 * is higher, so a product is on sale when its cheapest variant is: a variant at
 * the lowest calculated price has a higher original price. A product with no
 * price in a currency gets none of that currency's fields, so it drops out of
 * that currency's price filter and sort.
 */
function toPriceFields(currency: string, variants: PricedVariant[] | undefined) {
  const prices = (variants ?? []).flatMap((variant) => {
    const calculated = variant?.calculated_price?.calculated_amount
    if (typeof calculated !== 'number') return []

    const original = variant.calculated_price?.original_amount
    return [{ calculated, original: typeof original === 'number' ? original : calculated }]
  })

  if (!prices.length) return {}

  const min = Math.min(...prices.map(price => price.calculated))
  const max = Math.max(...prices.map(price => price.calculated))

  return {
    [`min_price_${currency}`]: min,
    [`max_price_${currency}`]: max,
    [`on_sale_${currency}`]: prices.some(price => price.calculated === min && price.original > min)
  }
}

const source = {
  fields: [
    ...TEXT_FIELDS,
    'status',
    'created_at',
    // The relation rather than `collection_id`, which still names a deleted
    // collection: a deleted one no longer resolves
    'collection.id',
    'sales_channels.id',
    'categories.id',
    'tags.id'
  ],
  transform: async (products: ProductRow[], { container }: SearchTypes.SearchIngestionContext) => {
    if (!products.length) return []

    const productIds = products.map(product => product.id)
    const [translations, prices] = await Promise.all([
      loadTranslations(productIds, container.query),
      loadPrices(productIds, container.query)
    ])

    return products.map(product => ({
      id: product.id,
      status: product.status,
      sales_channel_ids: ids(product.sales_channels),
      title: product.title ?? '',
      description: product.description ?? '',
      created_at: product.created_at,
      category_ids: ids(product.categories),
      ...(product.collection?.id ? { collection_id: product.collection.id } : {}),
      tag_ids: ids(product.tags),
      option_values: toOptionValues(product.options),

      ...Object.fromEntries(SEARCH_LOCALES.flatMap((locale) => {
        const translated = translations.get(locale)?.get(product.id) ?? product
        return [
          [`title_${localeKey(locale)}`, translated.title ?? ''],
          [`description_${localeKey(locale)}`, translated.description ?? ''],
          [`option_values_${localeKey(locale)}`, toOptionValues(translated.options)]
        ]
      })),

      ...Object.assign({}, ...SEARCH_CURRENCIES.map(currency =>
        toPriceFields(currency, prices.get(currency)?.get(product.id))))
    }))
  }
}

// Events: which products to read again

const payloadIds = (data: unknown) =>
  (Array.isArray(data) ? data : [data])
    .map(entry => (entry as { id?: string } | null)?.id)
    .filter((id): id is string => Boolean(id))

async function productIdsOf(
  query: RemoteQueryFunction,
  entity: string,
  path: string,
  entityIds: string[],
  withDeleted = false
) {
  if (!entityIds.length) return []

  const { data } = await query.graph({ entity, fields: [path], filters: { id: entityIds }, withDeleted })

  // Walks a dotted path like `products.id` through objects and arrays
  const walk = (value: unknown, keys: string[]): unknown[] => {
    if (Array.isArray(value)) return value.flatMap(item => walk(item, keys))
    if (!keys.length) return [value]
    if (!value || typeof value !== 'object') return []
    return walk((value as Record<string, unknown>)[keys[0]!], keys.slice(1))
  }

  return walk(data, path.split('.')).filter((id): id is string => typeof id === 'string')
}

/**
 * The products whose documents hold one of these values. Used when the records
 * linking them are already gone by the time the event is handled, like the
 * products of a deleted sales channel or collection.
 */
async function productIdsInIndex(query: RemoteQueryFunction, filters: SearchTypes.SearchFilters) {
  const productIds: string[] = []
  const take = 200

  for (let skip = 0; ; skip += take) {
    const { search_result: result } = await query.search({
      entity: 'product',
      fields: ['id'],
      filters,
      pagination: { skip, take }
    })

    productIds.push(...result.hits.map(hit => String(hit.id)))
    if (result.hits.length < take) return productIds
  }
}

/**
 * The products behind a translation: product text and option names and values
 * are indexed per locale. Category, collection and tag names are not indexed
 * (the storefront labels them from the Store API), so their translations are
 * ignored. A deleted translation is still read, soft-deleted.
 */
async function translationProductIds(query: RemoteQueryFunction, translationIds: string[]) {
  const { data } = await query.graph({
    entity: 'translation',
    fields: ['reference', 'reference_id'],
    filters: { id: translationIds },
    withDeleted: true
  })

  const references = (reference: string) => (data as { reference: string, reference_id: string }[])
    .filter(row => row.reference === reference)
    .map(row => row.reference_id)

  return [
    ...references('product'),
    ...await productIdsOf(query, 'product_option', 'products.id', references('product_option')),
    ...await productIdsOf(query, 'product_option_value', 'option.products.id', references('product_option_value'))
  ]
}

/**
 * A price list event names the changed price sets when prices were added,
 * updated or removed, and only the price list otherwise.
 */
async function priceListProductIds(query: RemoteQueryFunction, data: unknown, priceListIds: string[], deleted: boolean) {
  const priceSetIds = (Array.isArray(data) ? data : [data])
    .flatMap(entry => (entry as { price_set_ids?: string[] } | null)?.price_set_ids ?? [])

  if (priceSetIds.length) {
    return productIdsOf(query, 'price_set', 'variant.product_id', priceSetIds)
  }

  return productIdsOf(query, 'price_list', 'prices.price_set.variant.product_id', priceListIds, deleted)
}

async function resolveProductIds(
  event: { name: string, data: unknown },
  { container }: SearchTypes.SearchIngestionContext
) {
  const eventIds = payloadIds(event.data)
  const [entity] = event.name.split('.')
  const deleted = event.name.endsWith('.deleted')
  const { query } = container

  if (!eventIds.length) return []

  let productIds: string[]
  switch (entity) {
    case 'product':
      productIds = eventIds
      break
    case 'product-variant':
      productIds = await productIdsOf(query, 'product_variant', 'product_id', eventIds, deleted)
      break
    case 'product-option':
      productIds = await productIdsOf(query, 'product_option', 'products.id', eventIds, deleted)
      break
    case 'product-option-value':
      productIds = await productIdsOf(query, 'product_option_value', 'option.products.id', eventIds, deleted)
      break
    case 'product-tag':
      productIds = await productIdsOf(query, 'product_tag', 'products.id', eventIds, deleted)
      break
    case 'product-category':
      productIds = await productIdsOf(query, 'product_category', 'products.id', eventIds, deleted)
      break
    case 'translation':
      productIds = await translationProductIds(query, eventIds)
      break
    case 'price-list':
      productIds = await priceListProductIds(query, event.data, eventIds, deleted)
      break
    case 'sales-channel':
      productIds = await productIdsInIndex(query, { sales_channel_ids: { $in: eventIds } })
      break
    case 'product-collection':
      productIds = await productIdsInIndex(query, { collection_id: { $in: eventIds } })
      break
    default:
      productIds = []
  }

  return [...new Set(productIds)]
}

export default defineSearchIndex({
  name: 'product',
  entity: 'product',
  fields,
  events: [
    'product.created',
    'product.updated',
    'product.deleted',
    'product-variant.created',
    'product-variant.updated',
    'product-variant.deleted',
    'product-option.updated',
    'product-option-value.updated',
    'product-tag.updated',
    'product-tag.deleted',
    'product-category.updated',
    'product-category.deleted',
    // Their products are unlinked first, so they are found in the index itself
    'sales-channel.deleted',
    'product-collection.deleted',
    // Translated titles, descriptions and option values
    'translation.created',
    'translation.updated',
    'translation.deleted',
    // Sale prices and the on-sale flag
    'price-list.created',
    'price-list.updated',
    'price-list.deleted',
    'price-list.prices_added',
    'price-list.prices_updated',
    'price-list.prices_removed'
  ],
  consume: graphConsume({
    ...source,
    resolve_ids: resolveProductIds,
    // Every other event, a deleted translation or variant included, means the
    // product must be read again. A product that is gone is deleted anyway.
    is_delete: event => event.name === 'product.deleted'
  }),
  seed: graphSeed(source)
})
