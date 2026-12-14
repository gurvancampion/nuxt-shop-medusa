import type { NuxtApp } from '#app'
import type { Cart, CartFailure } from '#shared/cart'
import type { Menus } from '#shared/menus'
import type { Market } from '#shared/types/market'
import type { HttpTypes } from '@medusajs/types'
import type { ComputedRef, Ref } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'

import { defaultMarket } from '#markets'
import { cartLines, cartNote, cartQuantity, cartSummary } from '#shared/cart'
import { toMenuLinks } from '#shared/menu-kind'
import { normalizeSearchTerm } from '#shared/search'

// What the store's WebMCP tools run, see `app/components/app/StoreTools.ts`, which registers them and loads this module
// on the first call. They read the catalog like the pages do, without the visitor's session, in the market on screen,
// and change the cart through `useCart()` alone, so the drawer, the header's count, the announcements and the errors
// follow as if the visitor had clicked.
//
// What they return is read by a model, in every call of a conversation, so each result stays small: a page of products
// is 10 by default and 20 at most, a product's variants 30 at most, a page's markdown 8,000 characters at most. Prices
// are formatted in the market's language and currency, like the page shows them. Text the store wrote, like a product's
// title or description, is untrusted: it is cut to one line without markup, so it can't pose as the result's structure,
// and the tools that return it say so with `untrustedContentHint`

/** What the tools read from the app, captured where they're registered: a call runs outside any component */
export interface StoreToolsContext {
  nuxtApp: NuxtApp
  router: Router
  route: RouteLocationNormalizedLoaded
  routeBaseName: ReturnType<typeof useRouteBaseName>
  localePath: ReturnType<typeof useLocalePath>
  market: ComputedRef<Market>
  /** A message of the locale files in the page's language */
  t: (key: string) => string
  /** The page's market code, like `fr-fr`, which formats the prices */
  locale: Ref<string>
  cart: CartStore
  drawer: Ref<boolean>
  /** Whether the assistant's panel is open, `useAssistant().open` */
  assistantOpen: Ref<boolean>
  menus: Ref<Menus | undefined>
  store: ReturnType<typeof useAppConfig>['store']
}

/** A page of products, see `searchCatalog` and `browseStore` */
interface ToolPagination {
  limit?: number
  cursor?: string
}

const PAGE_SIZE = 6
const MAX_PAGE_SIZE = 20
/** How many of each list `browse_store` gives without a collection, a page at a time */
const SECTION_PAGE_SIZE = 20
/** The most options a product's result lists, and values of each in `get_product` and in a list of products */
const MAX_OPTIONS = 6
const MAX_OPTION_VALUES = 30
const MAX_LISTED_VALUES = 10
/** The most names an error message lists, like the values of an option */
const MAX_LISTED_NAMES = 30
/** The most variants `get_product` lists, past which it says how many there are */
const MAX_VARIANTS = 30
/** The most lines `get_cart` lists */
const MAX_LINES = 50
/** The most a cart line can hold through `update_cart`, so an agent can't put a million of a product in the cart */
const MAX_LINE_QUANTITY = 99
/** The longest markdown `get_page` returns */
const MAX_PAGE_LENGTH = 8000
/** The longest id or handle an agent can pass */
const MAX_ID_LENGTH = 200

/** A failure the agent reads as is, rather than the generic one, see `run` */
class ToolError extends Error {}

/**
 * Runs a tool. Its own failures reach the agent as they are, as an error result with their message and no stack. Any
 * other one, like the backend being down, becomes one sentence the agent can act on. `backend: false` is for a tool
 * that only reads the storefront's own content, which a store without a backend still serves
 */
const run = async <T>(context: StoreToolsContext, work: () => Promise<T>, { backend = true } = {}): Promise<T> => {
  if (backend && !hasBackend(context.nuxtApp)) throw new ToolError('The store could not be read: it has no backend.')

  try {
    return await work()
  } catch (error) {
    if (error instanceof ToolError) throw error
    if (error instanceof TimeoutError) throw new ToolError('The store took too long to answer. Try again.')

    throw new ToolError('The store could not be read. Try again.')
  }
}

/** A request of a tool, aborted when the visitor stops the call or after `CATALOG_TIMEOUT` */
const request = <T>(signal: AbortSignal | undefined, work: (signal: AbortSignal) => Promise<T>) => withTimeout(work, CATALOG_TIMEOUT, signal)

/**
 * Text the store wrote, like a title, as one line: without markup, control or invisible characters, line breaks or
 * repeated spaces, and cut to `max` characters. It stays a plain string of the result, which nothing in it can end early
 */
const storeText = (value: string | null | undefined, max = 200) => {
  const text = (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .trim()

  if (!text) return undefined

  return text.length > max ? `${[...text].slice(0, max - 1).join('').trimEnd()}…` : text
}

/** A product's markdown description as plain text, see `storeText` */
const plainDescription = (markdown: string | undefined) => storeText(markdown
  ?.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
  // Emphasis markers, but not an underscore inside a word, like `snake_case`
  .replace(/[*~`]+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, ''), 600)

/** What an agent passed, quoted in a message about it: one line, cut, never markup the message could be read as */
const echo = (value: unknown) => JSON.stringify(String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').slice(0, 60))

/** An id an agent passed, or `undefined` when it isn't a short string */
const readId = (value: unknown) => typeof value === 'string' && value.trim() && value.trim().length <= MAX_ID_LENGTH ? value.trim() : undefined

/** Names an error message lists, at most `MAX_LISTED_NAMES`, saying how many it leaves out */
const nameList = (names: (string | undefined)[]) => `${JSON.stringify(names.slice(0, MAX_LISTED_NAMES))}${names.length > MAX_LISTED_NAMES ? ` and ${names.length - MAX_LISTED_NAMES} more` : ''}`

/** Folded for a comparison that ignores case and accents, like `Écru` and `ecru` */
const fold = (value: string) => value.normalize('NFD').replace(/\p{M}+/gu, '').trim().toLowerCase()

const money = (context: StoreToolsContext, amount: number, currencyCode: string) => formatMoney(amount, currencyCode, context.locale.value)

/** A price as the page shows it, with the price before a sale next to it */
const priceFields = (context: StoreToolsContext, price: ProductPrice | undefined, from = false) => price
  ? {
      price: `${from ? 'from ' : ''}${money(context, price.amount, price.currencyCode)}`,
      ...isDiscounted(price) && { compare_at_price: money(context, price.originalAmount, price.currencyCode) }
    }
  : {}

const productPath = (context: StoreToolsContext, handle: string) => context.localePath(`/products/${encodeURIComponent(handle)}`)

/** The page size and the page of a tool's `pagination`, its cursor being the next page's number */
const readPagination = (pagination: ToolPagination | undefined, pageSize = PAGE_SIZE) => {
  const limit = pagination?.limit ?? pageSize
  const cursor = pagination?.cursor

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) throw new ToolError(`pagination.limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)

  const page = cursor === undefined ? 1 : Number(cursor)

  if (!Number.isInteger(page) || page < 1 || page > MAX_LISTING_PAGE) throw new ToolError('pagination.cursor isn\'t one this tool returned.')

  return { limit, page }
}

const availabilityText = { 'available': 'available', 'sold-out': 'sold out', 'unavailable': 'unavailable in this market' } as const

/** A product of a list, from `PRODUCT_CARD_FIELDS`: what its card shows, and the options to choose */
const listedProduct = (context: StoreToolsContext, product: HttpTypes.StoreProduct) => {
  const card = toProductCard(product)
  // In the admin's order, like the product page, sizes in size order: `*options.values` brings their rank
  const options = (product.options ?? []).filter(option => (option.values?.length ?? 0) > 1)
    .map(option => ({ ...option, values: [...option.values ?? []].sort((a, b) => ((a as { rank?: number }).rank ?? Infinity) - ((b as { rank?: number }).rank ?? Infinity)) }))
  const cut = options.length > MAX_OPTIONS || options.some(option => option.values.length > MAX_LISTED_VALUES)

  // No handle: the URL holds it, and `get_product` takes either
  return {
    id: card.id,
    title: storeText(card.title),
    url: productPath(context, card.handle),
    ...priceFields(context, card.price, card.priceRange),
    availability: availabilityText[card.availability],
    ...options.length > 0 && {
      options: Object.fromEntries(options.slice(0, MAX_OPTIONS).map(option => [storeText(option.title, 60), option.values.slice(0, MAX_LISTED_VALUES).map(value => storeText(value.value, 60))]))
    },
    ...cut && { options_note: 'It has more options or values than listed: get_product lists them.' },
    // A product with one variant can go in the cart as it is
    ...card.variantId && { variant_id: card.variantId }
  }
}

/** A page of the search index's products, by relevance for a term or in a listing's sort, see `listingSearchQueries` */
const searchPage = async (context: StoreToolsContext, listing: Omit<ListingRequest, 'page' | 'perPage'>, pagination: ToolPagination | undefined, signal?: AbortSignal) => {
  const { limit, page } = readPagination(pagination)
  const market = context.market.value
  const client = context.nuxtApp.$catalog
  const { queries } = listingSearchQueries(market, { ...listing, page, perPage: limit })

  const [result] = await request(signal, signal => searchProducts(client, queries, { signal }))
  const ids = result?.hits.map(hit => hit.id) ?? []
  const count = result?.metadata.count ?? 0

  // The cards in the market, in the order of the hits, without a product the Store API no longer has
  const products = ids.length
    ? await request(signal, signal => client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
        query: { id: ids, limit: ids.length, region_id: market.regionId, country_code: market.countryCode, fields: `${PRODUCT_CARD_FIELDS},*options.values` },
        signal
      })).then(({ products }) => {
        const byId = new Map(products.map(product => [product.id, product]))

        return ids.flatMap(id => byId.get(id) ?? [])
      })
    : []

  return {
    products: products.map(product => listedProduct(context, product)),
    pagination: {
      total_count: count,
      has_next_page: page * limit < count,
      ...page * limit < count && { cursor: String(page + 1) }
    }
  }
}

/** A product with every variant, by id or handle, in the market on screen, see `PRODUCT_PAGE_FIELDS` */
const loadDetail = async (context: StoreToolsContext, by: { id: string } | { handle: string }, signal?: AbortSignal) => {
  const market = context.market.value
  const { products } = await request(signal, signal => context.nuxtApp.$catalog.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
    query: { ...by, limit: 1, region_id: market.regionId, country_code: market.countryCode, fields: PRODUCT_PAGE_FIELDS },
    signal
  }))

  return products[0] ? toProductDetail(products[0]) : undefined
}

/** The product of a variant, `undefined` when the variant doesn't exist or isn't sold through the store */
const loadVariantProduct = async (context: StoreToolsContext, variantId: string, signal?: AbortSignal) => {
  const variant = await request(signal, signal => context.nuxtApp.$catalog.client.fetch<HttpTypes.StoreProductVariantResponse>(`/store/product-variants/${encodeURIComponent(variantId)}`, {
    query: { fields: 'id,product_id' },
    signal
  })).then(({ variant }) => variant, (error: unknown) => {
    if ((error as { status?: number }).status === 404) return undefined

    throw error
  })

  return variant?.product_id ? loadDetail(context, { id: variant.product_id }, signal) : undefined
}

/**
 * The product an agent names: a product id, a variant id, a handle, or a product's URL. Without one, the product page
 * on screen, with the options its URL selects
 */
const resolveProduct = async (context: StoreToolsContext, value: unknown, signal?: AbortSignal) => {
  if (value === undefined || value === '') {
    if (context.routeBaseName(context.route) !== 'products-handle') {
      throw new ToolError('No product is on screen. Pass a product id, a variant id or a handle, like the ones search_catalog returns.')
    }

    const handle = String(context.route.params.handle)
    const product = await loadDetail(context, { handle }, signal)

    return product && { product, query: context.route.query }
  }

  const id = readId(value)

  if (!id) throw new ToolError(`id must be a product id, a variant id or a handle, of at most ${MAX_ID_LENGTH} characters.`)

  if (/^variant_/i.test(id)) {
    const product = await loadVariantProduct(context, id, signal)

    return product && { product, variantId: product.variants.some(variant => variant.id === id) ? id : undefined }
  }

  if (/^prod_/i.test(id)) {
    const product = await loadDetail(context, { id }, signal)

    return product && { product }
  }

  // A handle, or a product URL, with or without the market's prefix and the options it selects
  const [, fromPath, search] = /\/products\/([^/?#]+)\/?(?:\?([^#]*))?/.exec(id) ?? []
  let handle = id

  try {
    handle = fromPath ? decodeURIComponent(fromPath) : id
  } catch {
    // Kept as it is: no product has it
  }

  const product = /^[^\s/?#]+$/.test(handle) ? await loadDetail(context, { handle }, signal) : undefined

  return product && { product, query: search ? Object.fromEntries(new URLSearchParams(search)) : undefined }
}

/** The options a shopper chooses on a product: the ones with more than one value, like on its page */
const choosableOptions = (product: ProductDetail) => product.options.filter(option => option.values.length > 1)

/** The variant's value of each option, by name, like `{ Size: 'M' }` */
const variantOptions = (product: ProductDetail, variant: ProductVariant) => Object.fromEntries(choosableOptions(product).slice(0, MAX_OPTIONS).map(option => [
  storeText(option.title, 60),
  storeText(option.values.find(value => value.id === variant.options[option.id])?.value, 60)
]))

/** The URL of a product on a variant, like `/products/hoodie?Size=M&Color=Black`, see `productSelectionPath` */
const variantPath = (context: StoreToolsContext, product: ProductDetail, variant?: ProductVariant) => productSelectionPath(
  productPath(context, product.handle),
  variant
    ? choosableOptions(product).flatMap((option) => {
        const value = option.values.find(value => value.id === variant.options[option.id])

        return value ? [{ name: option.title, value: value.value }] : []
      })
    : []
)

/** How a variant's stock reads, like the product page */
const stockText = (variant: ProductVariant) => {
  if (!variant.price) return 'unavailable in this market'
  if (!variant.inStock) return 'sold out'

  return variant.lowStock && variant.quantity !== undefined ? `only ${variant.quantity} left` : 'in stock'
}

/**
 * The value ids an agent's choice names, by option id. Option names and values are matched without case or accents,
 * in the language on screen. A name or a value the product doesn't have is a `ToolError` that lists the right ones
 */
const readSelection = (product: ProductDetail, selected: unknown) => {
  if (selected === undefined) return new Map<string, string>()
  if (!Array.isArray(selected) || selected.length > 10) throw new ToolError('selected must be a list of at most 10 options, like [{"name":"Size","label":"M"}].')

  const choice = new Map<string, string>()

  for (const entry of selected as unknown[]) {
    const { name, label } = (entry ?? {}) as { name?: unknown, label?: unknown }

    if (typeof name !== 'string' || typeof label !== 'string') throw new ToolError('Each selected option needs a name and a label, like {"name":"Size","label":"M"}.')

    const option = product.options.find(option => fold(option.title) === fold(name))

    if (!option) throw new ToolError(`The product has no option ${echo(name)}. Its options are ${nameList(product.options.map(option => storeText(option.title, 60)))}.`)

    const value = option.values.find(value => fold(value.value) === fold(label))

    if (!value) throw new ToolError(`${JSON.stringify(storeText(option.title, 60))} has no value ${echo(label)}. Its values are ${nameList(option.values.map(value => storeText(value.value, 60)))}.`)

    choice.set(option.id, value.id)
  }

  return choice
}

/** The choice a product page's URL makes, like `?Size=M`, by option id, ignoring what isn't an option of the product */
const querySelection = (product: ProductDetail, query: Record<string, unknown> | undefined) => new Map(choosableOptions(product).flatMap((option) => {
  const entry = Object.entries(query ?? {}).find(([name]) => fold(name) === fold(option.title))?.[1]
  const label = [entry].flat()[0]
  const value = typeof label === 'string' ? option.values.find(value => fold(value.value) === fold(label)) : undefined

  return value ? [[option.id, value.id] as const] : []
}))

const matches = (variant: ProductVariant, choice: Map<string, string>, except?: string) =>
  [...choice].every(([optionId, valueId]) => optionId === except || variant.options[optionId] === valueId)

/** `get_product`: a product with its options and variants, narrowed to a choice of options */
export const getProduct = (context: StoreToolsContext, input: { id?: string, selected?: { name: string, label: string }[] }, signal?: AbortSignal) => run(context, async () => {
  const found = await resolveProduct(context, input?.id, signal)

  if (!found) throw new ToolError(`No product has the id or handle ${echo(input?.id)}. Find one with search_catalog.`)

  const { product } = found
  const variantId = 'variantId' in found ? found.variantId : undefined
  const fromVariant = variantId ? product.variants.find(variant => variant.id === variantId) : undefined
  // The agent's choice, else the variant it named, else the one the page's URL selects
  const choice = input?.selected !== undefined
    ? readSelection(product, input.selected)
    : fromVariant
      ? new Map(Object.entries(fromVariant.options))
      : querySelection(product, 'query' in found ? found.query : undefined)

  const variants = product.variants.filter(variant => matches(variant, choice))
  const priced = product.variants.flatMap(variant => variant.price ? [variant.price] : [])
  const cheapest = priced.reduce<ProductPrice | undefined>((low, price) => !low || price.amount < low.amount ? price : low, undefined)
  // A variant's price shows only when the variants' prices differ, the product's being theirs otherwise
  const onePrice = priced.length === product.variants.length && new Set(priced.map(price => `${price.amount}/${price.originalAmount}`)).size === 1

  const selected = choosableOptions(product).flatMap((option) => {
    const value = option.values.find(value => value.id === choice.get(option.id))

    return value ? [{ name: storeText(option.title, 60), label: storeText(value.value, 60) }] : []
  })

  return {
    id: product.id,
    handle: product.handle,
    title: storeText(product.title),
    url: productPath(context, product.handle),
    ...product.description && { description: plainDescription(product.description) },
    ...product.material && { material: storeText(product.material, 60) },
    ...product.collection && { collection: storeText(product.collection.title, 60) },
    ...priceFields(context, cheapest, new Set(priced.map(price => price.amount)).size > 1),
    // Like the product page: a value exists when a variant has it with the other options chosen, and is available when
    // one of those can be bought. Each says so only when it doesn't, to keep the result short
    options: choosableOptions(product).slice(0, MAX_OPTIONS).map(option => ({
      name: storeText(option.title, 60),
      ...option.values.length > MAX_OPTION_VALUES && { values_total: option.values.length },
      values: option.values.slice(0, MAX_OPTION_VALUES).map((value) => {
        const candidates = product.variants.filter(variant => variant.options[option.id] === value.id && matches(variant, choice, option.id))

        return {
          label: storeText(value.value, 60),
          ...!candidates.length && { exists: false },
          ...!candidates.some(variant => variant.purchasable) && { available: false }
        }
      })
    })),
    ...selected.length > 0 && { selected },
    // Their options name them, and their stock says whether they can be bought
    variants: variants.slice(0, MAX_VARIANTS).map((variant) => {
      const options = variantOptions(product, variant)

      return {
        id: variant.id,
        ...Object.keys(options).length ? { options } : storeText(variant.title, 100) && { title: storeText(variant.title, 100) },
        ...!onePrice && priceFields(context, variant.price),
        stock: stockText(variant)
      }
    }),
    ...choosableOptions(product).length > MAX_OPTIONS && { options_total: choosableOptions(product).length },
    ...variants.length > MAX_VARIANTS && { variants_total: variants.length },
    ...(variants.length > MAX_VARIANTS || choosableOptions(product).some(option => option.values.length > MAX_OPTION_VALUES)) && {
      note: 'Not every value or variant is listed: pass the options the user wants in selected to list the variants that have them.'
    },
    ...!variants.length && { message: 'No variant has these options.' }
  }
})

/** `show_variant`: opens a product's page on a variant */
export const showVariant = (context: StoreToolsContext, input: { id: string }, signal?: AbortSignal) => run(context, async () => {
  if (input?.id === undefined || input.id === '') throw new ToolError('id is required: a variant id, or a product id or handle.')

  const found = await resolveProduct(context, input.id, signal)

  if (!found) throw new ToolError(`No product has the id or handle ${echo(input.id)}. Find one with search_catalog.`)

  const variant = 'variantId' in found && found.variantId ? found.product.variants.find(variant => variant.id === found.variantId) : undefined
  const path = variantPath(context, found.product, variant)

  if (signal?.aborted) throw new ToolError('Stopped.')

  if (await context.router.push(path)) throw new ToolError(`The product page could not be opened: ${path}.`)

  return {
    url: context.router.currentRoute.value.fullPath,
    title: storeText(found.product.title),
    ...variant && {
      variant: { id: variant.id, options: variantOptions(found.product, variant), ...priceFields(context, variant.price), stock: stockText(variant) }
    }
  }
})

/** `search_catalog`: products matching a term, by relevance, in the market on screen */
export const searchCatalog = (context: StoreToolsContext, input: { query: string, filters?: { min_price?: number, max_price?: number, on_sale?: boolean }, pagination?: ToolPagination }, signal?: AbortSignal) => run(context, async () => {
  const term = normalizeSearchTerm(typeof input?.query === 'string' ? input.query : undefined)

  if (!term) throw new ToolError('query is required: the words to search for, like "green hoodie".')

  const { min_price: min, max_price: max, on_sale: onSale } = input.filters ?? {}
  const bound = (value: unknown, name: string) => {
    if (value === undefined) return undefined
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new ToolError(`filters.${name} must be a positive number in the currency on screen.`)

    return value
  }

  const price = { min: bound(min, 'min_price'), max: bound(max, 'max_price') }

  if (price.min !== undefined && price.max !== undefined && price.min > price.max) throw new ToolError('filters.min_price is higher than filters.max_price.')
  if (onSale !== undefined && typeof onSale !== 'boolean') throw new ToolError('filters.on_sale must be true or false.')

  const page = await searchPage(context, {
    term,
    sort: 'relevance',
    filters: { ...emptyListingFilters(), price, onSale: !!onSale }
  }, input.pagination, signal)

  return {
    ...page,
    currency: context.market.value.currencyCode.toUpperCase(),
    ...!page.products.length && { message: 'No product matches. Try other words, or browse the store with browse_store.' }
  }
})

/** The main menu in the market's language, for the departments, see `catalogSections` */
const mainMenu = (context: StoreToolsContext) => toMenuLinks(context.menus.value?.['main-menu'], context.market.value.language, defaultMarket.language)

/** The pages and policies of the store in the market's language, from the list the search palette matches */
const listPages = async (context: StoreToolsContext, signal?: AbortSignal) => {
  const entries = await request(signal, signal => $fetch('/api/content/search', { query: { language: context.market.value.language }, signal }))

  return entries
    .filter(entry => entry.kind === 'page' || entry.kind === 'policy')
    .map(entry => ({ title: storeText(entry.title, 100), path: entry.path }))
}

/** `browse_store`: the store's sections, or a page of a collection's products, as its page lists them */
export const browseStore = (context: StoreToolsContext, input: { collection?: string, type?: string, sort?: ListingSort, pagination?: ToolPagination }, signal?: AbortSignal) => run(context, async () => {
  const market = context.market.value
  const catalog = await fetchCatalog(market, context.nuxtApp)
  const menu = mainMenu(context)
  const { departments, types } = catalogSections(catalog, menu, context.store.collection.hidden)
  const entry = (item: CatalogEntry) => ({ title: storeText(item.title, 100), handle: item.handle, url: context.localePath(`/collections/${encodeURIComponent(item.handle)}`) })
  const t = context.t

  if (input?.collection === undefined || input.collection === '') {
    if (input?.type || input?.sort) throw new ToolError('Pass a collection to list its products: a handle from browse_store without arguments, or "all".')

    // Each list a page at a time, `SECTION_PAGE_SIZE` by default, like a store with many collections
    const { limit, page } = readPagination(input?.pagination, SECTION_PAGE_SIZE)
    const lists = {
      departments: departments.map(entry),
      collections: sortByMenu(catalog.collections, menu).map(entry),
      types: types.map(entry),
      pages: await listPages(context, signal).catch(() => [])
    }
    const cut = Object.entries(lists).filter(([, list]) => list.length > page * limit)

    return {
      ...page === 1 && { all_products: { title: t('collection.allProducts.title'), handle: 'all', url: context.localePath('/collections/all') } },
      ...Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, list.slice((page - 1) * limit, page * limit)])),
      ...cut.length > 0 && {
        pagination: { has_next_page: true, cursor: String(page + 1), totals: Object.fromEntries(cut.map(([name, list]) => [name, list.length])) }
      }
    }
  }

  const sort = input.sort ?? 'collection-default'

  if (!COLLECTION_SORTS.includes(sort)) throw new ToolError(`sort must be one of ${COLLECTION_SORTS.join(', ')}.`)

  // A handle, `<department>/<type>`, or a collection's URL
  const [handle = '', typeFromPath] = String(input.collection).replace(/^.*\/collections\//, '').replace(/[?#].*$/, '').split('/').filter(Boolean)
  const typeHandle = input.type || typeFromPath

  if (handle === 'all') {
    const type = typeHandle ? types.find(type => type.handle === typeHandle) : undefined

    if (typeHandle && !type) throw new ToolError(`No product type has the handle ${echo(typeHandle)}. The types are ${nameList(types.map(type => type.handle))}.`)

    return {
      collection: type ? entry(type) : { title: t('collection.allProducts.title'), handle: 'all', url: context.localePath('/collections/all') },
      ...await searchPage(context, { scope: type ? { categoryIds: [type.id] } : undefined, sort }, input.pagination, signal)
    }
  }

  const listing = resolveListing(catalog, types, handle, typeHandle)

  if (!listing) {
    throw new ToolError(typeHandle && findCatalogEntry(catalog, handle)
      ? `${echo(handle)} has no product type ${echo(typeHandle)}. The types are ${nameList(types.map(type => type.handle))}.`
      : `No collection has the handle ${echo(handle)}. Call browse_store without arguments for the list.`)
  }

  // A department offers the types it has products of, like its page's tabs
  const department = !listing.type && departments.some(department => department.id === listing.entry.id)
  const offered = department ? await request(signal, signal => loadDepartmentTypes(context.nuxtApp.$catalog, listing.entry, types, catalog, { signal })).catch(() => []) : []

  return {
    collection: {
      ...entry(listing.entry),
      ...listing.entry.description && { description: storeText(listing.entry.description, 300) }
    },
    ...listing.type && { type: { title: storeText(listing.type.title, 100), handle: listing.type.handle } },
    ...listing.type && { url: context.localePath(`/collections/${encodeURIComponent(listing.entry.handle)}/${encodeURIComponent(listing.type.handle)}`) },
    ...offered.length > 0 && { types: offered.map(type => ({ title: storeText(type.title, 100), handle: type.handle })) },
    ...await searchPage(context, { scope: listing.scope, sort }, input.pagination, signal)
  }
})

/**
 * The language of the file a content page shows in the market on screen: its own, or the default market's when the file
 * isn't translated. From the lists the storefront already reads, cached like every content route
 */
const contentLanguage = async (context: StoreToolsContext, path: string, signal?: AbortSignal) => {
  const query = { language: context.market.value.language }
  const [, kind, blog, handle] = path.split('/')

  if (kind === 'blogs') {
    const { articles } = await request(signal, signal => $fetch(`/api/content/blogs/${blog}`, { query, signal }))

    return articles.find(article => article.handle === handle)?.language
  }

  const entries = await request(signal, signal => $fetch('/api/content/search', { query, signal }))

  return entries.find(entry => entry.path === path)?.language
}

/** A language's name in English, like `French` for `fr` */
const languageName = (language: string) => {
  try {
    return new Intl.DisplayNames('en', { type: 'language' }).of(language) ?? language
  } catch {
    return language
  }
}

/** `get_page`: a policy, a page or an article as markdown, its markdown version for agents, in the market on screen */
export const getPage = (context: StoreToolsContext, input: { path: string }, signal?: AbortSignal) => run(context, async () => {
  const raw = typeof input?.path === 'string' ? input.path.trim() : ''

  // The path alone, without the site, the market's prefix, the query, `.md` or a trailing slash
  const path = raw
    .replace(/^[a-z][a-z\d+.-]*:\/\/[^/]+/i, '')
    .replace(/[?#].*$/, '')
    .replace(/\.md$/i, '')
    .replace(/\/+$/, '')
    .replace(/^\/?(?:[a-z]{2,3}-[a-z]{2}(?=\/))?\/?/i, '/')

  if (!/^\/(?:(?:policies|pages)\/[\w-]{1,100}|blogs\/[\w-]{1,100}\/[\w-]{1,100})$/.test(path)) {
    throw new ToolError('path must be a policy, a page or an article, like "/policies/refund-policy" or "/pages/about". browse_store lists them.')
  }

  const url = context.localePath(path)
  const [markdown, language] = await Promise.all([
    request(signal, signal => $fetch<string>(`${url}.md`, { responseType: 'text', signal })).catch(async (error: unknown) => {
      if ((error as { status?: number }).status !== 404) throw error

      const pages = await listPages(context, signal).catch(() => [])

      throw new ToolError(`The store has no page at ${path}.${pages.length ? ` Its pages are ${nameList(pages.map(page => page.path))}.` : ''}`)
    }),
    contentLanguage(context, path, signal).catch(() => undefined)
  ])

  // Without its front matter, whose title the page's heading repeats
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n+/, '')
  const shown = context.market.value.language

  return {
    url,
    // A file not translated yet is the default language's, like on the page
    ...language && language !== shown && {
      language,
      note: `This page isn't translated into ${languageName(shown)}: its text is in ${languageName(language)}.`
    },
    markdown: body.length > MAX_PAGE_LENGTH ? `${body.slice(0, MAX_PAGE_LENGTH)}\n\n[The rest is on the page.]` : body
  }
}, { backend: false })

/** The cart as an agent reads it: its lines, with their ids, and its totals, in its currency */
const describeCart = (context: StoreToolsContext, cart: Cart) => {
  const lines = cartLines(cart)
  const summary = cartSummary(cart)
  const format = (amount: number) => money(context, amount, cart.currency_code)
  const note = storeText(cartNote(cart), 500)

  return {
    id: cart.id,
    currency: cart.currency_code.toUpperCase(),
    line_items: lines.slice(0, MAX_LINES).map(line => ({
      id: line.id,
      item: {
        id: line.variantId,
        title: storeText(line.title),
        ...line.variantTitle && { variant: storeText(line.variantTitle, 100) }
      },
      ...line.handle && { url: productPath(context, line.handle) },
      quantity: line.quantity,
      ...line.unitPrice && priceFields(context, line.unitPrice),
      ...line.amount && { total: format(line.amount.amount) },
      ...line.amount && line.amount.originalAmount > line.amount.amount && { total_before_discounts: format(line.amount.originalAmount) }
    })),
    ...lines.length > MAX_LINES && { line_items_total: lines.length },
    item_count: cartQuantity(cart),
    ...!lines.length && { message: 'The cart is empty.' },
    totals: [
      ...summary.rows.map(row => ({ type: row.kind, ...row.code && { code: row.code }, ...row.automatic && { automatic: true }, amount: format(row.amount) })),
      { type: 'total', amount: format(summary.total) },
      ...summary.includedTax ? [{ type: 'included_tax', amount: format(summary.includedTax) }] : []
    ],
    ...note && { note },
    checkout_url: context.localePath('/checkout')
  }
}

const EMPTY_CART = { line_items: [], item_count: 0, message: 'The cart is empty.' }

/**
 * The visitor's cart, read again after the changes on their way. `null` when they have none. A cart that couldn't be
 * read is a `ToolError`, never an empty cart
 */
const readCart = async (context: StoreToolsContext) => {
  await context.cart.refresh()

  const cart = context.cart.cart.value
  const failed = context.t('cart.notices.load')
  const alert = context.cart.alert.value
  // Like the page, which keeps showing the cart it had with the notice that it could not be read again
  const stale = !!alert && [alert.title, alert.description].some(text => text?.includes(failed))

  if (stale && !cart) throw new ToolError('The cart could not be read. Try again.')

  return { cart, stale }
}

/** The cart, read again before a change: one Medusa didn't answer for can't be changed */
const readFreshCart = async (context: StoreToolsContext) => {
  const { cart, stale } = await readCart(context)

  if (stale) throw new ToolError('The cart could not be read. Try again.')

  return cart
}

/** `get_cart`: the visitor's cart */
export const getCart = (context: StoreToolsContext, _input: Record<string, never>, _signal?: AbortSignal) => run(context, async () => {
  const { cart, stale } = await readCart(context)

  if (!cart) return EMPTY_CART

  return {
    ...describeCart(context, cart),
    ...stale && { warning: 'The store could not be reached: this is the cart as the page last read it, which may be out of date. Read it again before relying on it.' }
  }
})

/** Why a change failed, in the codes of the Universal Commerce Protocol's cart messages where one fits */
const FAILURE_CODES: Record<CartFailure, string> = {
  stock: 'out_of_stock',
  price: 'item_unavailable',
  missing: 'not_found',
  completed: 'cart_completed',
  error: 'error'
}

interface CartMessage {
  type: 'error' | 'info'
  code: string
  content: string
  path: string
}

/** The end of the last `update_cart` call's turn, see `inCartTurn` */
let cartTurn: Promise<void> = Promise.resolve()

/**
 * Runs `update_cart` calls one after the other, each reading the cart the previous one left, so calls made at once for
 * the same variant set its quantity in turn rather than each adding it. A call's turn ends when it answers or when the
 * visitor stops it: it then sends nothing more, and what it already sent is in `useCart()`'s own queue, which the next
 * call's reading of the cart waits for. A call stopped while it waits for its turn never runs
 */
const inCartTurn = <T>(signal: AbortSignal | undefined, work: () => Promise<T>): Promise<T> => {
  const previous = cartTurn
  const result = previous.then(() => signal?.aborted ? Promise.reject(new ToolError('Stopped.')) : work())

  cartTurn = previous.then(() => new Promise<void>((resolve) => {
    result.then(() => resolve(), () => resolve())
    signal?.addEventListener('abort', () => resolve(), { once: true })
  }))

  return result
}

/**
 * `update_cart`: sets how many of each variant or line the cart holds, one item after the other, through `useCart()`.
 * A variant the cart doesn't hold is added, with the line shown at once like a click on "Add to cart" does. Once the
 * visitor stops the call, the items left aren't sent. A failure, like more than the stock, is a message of the result
 * and shows on the page like any other, on its line or in the cart's alert. An unknown id, or a quantity past
 * `MAX_LINE_QUANTITY`, never reaches the cart
 */
export const updateCart = (context: StoreToolsContext, input: { line_items: { item: { id: string }, quantity: number }[] }, signal?: AbortSignal) => inCartTurn(signal, () => run(context, async () => {
  const items = input?.line_items

  if (!Array.isArray(items) || !items.length || items.length > 10) throw new ToolError('line_items must list 1 to 10 items, like [{"item":{"id":"variant_…"},"quantity":1}].')

  const { cart } = context
  const messages: CartMessage[] = []
  let changed = 0

  await readFreshCart(context)

  for (const [index, entry] of (items as unknown[]).entries()) {
    // A call the visitor stopped changes nothing more
    if (signal?.aborted) break

    const path = `$.line_items[${index}]`
    const { item, quantity } = (entry ?? {}) as { item?: { id?: unknown }, quantity?: unknown }
    const id = readId(item?.id)
    const fail = (code: string, content: string, type: CartMessage['type'] = 'error') => messages.push({ type, code, content, path })

    if (!Number.isInteger(quantity) || (quantity as number) < 0 || (quantity as number) > MAX_LINE_QUANTITY) {
      fail('invalid_quantity', `quantity must be a whole number from 0 to ${MAX_LINE_QUANTITY}.`)
      continue
    }

    const count = quantity as number
    const current = cart.cart.value

    let result: CartResult

    if (id && /^cali_/i.test(id)) {
      const line = current?.items?.find(line => line.id === id)

      if (!line) {
        fail('not_found', `The cart has no line ${echo(id)}. Read its lines with get_cart.`)
        continue
      }

      result = await cart.setQuantity(line.id, count)
    } else if (id && /^variant_/i.test(id)) {
      const line = cartLines(current).find(line => line.variantId === id)

      if (line?.id) {
        result = await cart.setQuantity(line.id, count)
      } else if (count === 0) {
        fail('not_in_cart', `The cart doesn't hold ${echo(id)}.`, 'info')
        continue
      } else {
        const product = await loadVariantProduct(context, id, signal)
        const variant = product?.variants.find(variant => variant.id === id)

        if (!product || !variant) {
          fail('not_found', `No variant has the id ${echo(id)}. Find its id with get_product.`)
          continue
        }

        if (signal?.aborted) break

        result = await cart.add(variant.id, count, {
          handle: product.handle,
          title: product.title,
          variantTitle: variant.title,
          thumbnail: product.images.find(image => image.id === variant.images[0])?.url ?? product.thumbnail,
          unitPrice: variant.price
        })
      }
    } else if (id && /^prod_/i.test(id)) {
      fail('invalid_id', `${echo(id)} is a product. Add one of its variants: get_product lists their ids.`)
      continue
    } else {
      fail('invalid_id', 'item.id must be a variant id, or a line id from get_cart.')
      continue
    }

    if (result.ok) changed++
    else fail(FAILURE_CODES[result.failure], result.message)
  }

  await cart.settle()

  // The drawer then shows the cart, like after a click on "Add to cart", unless the assistant's panel or the cart page
  // already shows it. Not before: the drawer is a modal, which would hide the activity's stop button from the keyboard
  // and screen readers while the call runs
  if (changed && !signal?.aborted && !context.assistantOpen.value && context.routeBaseName(context.route) !== 'cart') {
    context.drawer.value = true
  }

  const after = cart.cart.value
  const outcome = { ...after ? describeCart(context, after) : EMPTY_CART, ...messages.length > 0 && { messages } }

  // Nothing changed and something failed: an error result, which still says why and what the cart holds
  if (!changed && messages.some(message => message.type === 'error')) {
    return { content: [{ type: 'text' as const, text: JSON.stringify(outcome) }], isError: true }
  }

  return outcome
}))

/**
 * `proceed_to_checkout`: opens the checkout page and does nothing else. The page offers no tool, so the visitor fills
 * in their details and pays themselves
 */
export const proceedToCheckout = (context: StoreToolsContext, _input: Record<string, never>, signal?: AbortSignal) => run(context, async () => {
  await context.cart.settle()

  const cart = await readFreshCart(context)

  if (!cart?.items?.length) throw new ToolError('The cart is empty. Add products with update_cart, or add_to_cart on a product page, first.')
  if (signal?.aborted) throw new ToolError('Stopped.')

  const path = context.localePath('/checkout')

  if (await context.router.push(path)) throw new ToolError('The checkout page could not be opened.')

  return {
    url: path,
    message: 'The checkout page is open. The user enters their address, chooses a shipping option and pays there themselves: no tool works on it. Tell them the order is ready to review.'
  }
})
