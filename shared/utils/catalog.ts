import type { HttpTypes } from '@medusajs/types'
import type { Market } from '../types/market'
import type { CatalogClient } from './medusa'

// The store's collections and categories, the departments and types they make, and the product cards of a list. Each
// loader takes the catalog client, which never sends the customer's token, so the app (`useCatalogClient()`) and the
// server routes (`useServerCatalogClient(event)`) share them and read the same prices

/**
 * A product collection or a product category: what `/collections/<handle>` shows, a collection when one has the
 * handle, else a category
 */
export interface CatalogEntry {
  kind: 'collection' | 'category'
  id: string
  handle: string
  /** A collection's title or a category's name, translated in the store locale of the request */
  title: string
  /** A category's description. Collections have none */
  description?: string
  /** The landscape banner, the `image` key of its metadata */
  image?: string
  /** The portrait banner, the `portrait_image` key of its metadata, shown on portrait screens */
  portraitImage?: string
  /**
   * A category's parent. A nested category is neither a department nor a type, see `catalogSections`, but
   * `/collections/<handle>` still finds it
   */
  parentId?: string
  /**
   * How many products a category has, published in the publishable key's sales channel, from the search index.
   * Missing for collections, and for every category when the count couldn't be read, see `Catalog.counted`
   */
  productCount?: number
}

/** Every collection, newest first, and every category, in the order of the tree: each one by rank, then its children */
export interface Catalog {
  collections: CatalogEntry[]
  categories: CatalogEntry[]
  /**
   * Whether the categories' product counts were read. When the search route fails or doesn't answer in time, every
   * category is kept, empty or not, and a page built on it shouldn't be cached
   */
  counted: boolean
}

/** Options of the catalog loaders */
export interface CatalogRequestOptions {
  /** Aborts the requests, see `withTimeout` */
  signal?: AbortSignal
}

/** How long the category counts may take before the catalog does without them, in seconds */
const COUNTS_TIMEOUT = 3

/** The page size used to read every collection and category, which the Store API returns 10 and 50 at a time by default */
const PAGE_SIZE = 100

const banner = (metadata: Record<string, unknown> | null | undefined, key: string) => {
  const value = metadata?.[key]

  return typeof value === 'string' && value ? value : undefined
}

const readAll = async <T>(load: (offset: number) => Promise<{ items: T[], count: number }>) => {
  const all: T[] = []

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { items, count } = await load(offset)

    all.push(...items)

    if (!items.length || all.length >= count) return all
  }
}

/** Categories in the order of the tree: the top level by rank, each followed by its own children by rank */
const sortByTree = <T extends Pick<HttpTypes.StoreProductCategory, 'id' | 'rank' | 'parent_category_id'>>(categories: T[]) => {
  const ids = new Set(categories.map(category => category.id))
  const children = new Map<string | null, T[]>()

  // A category whose parent the Store API doesn't return, like an internal one, goes at the top level
  for (const category of categories) {
    const parent = category.parent_category_id && ids.has(category.parent_category_id) ? category.parent_category_id : null

    children.set(parent, [...children.get(parent) ?? [], category])
  }

  const sorted: T[] = []
  const visit = (parent: string | null) => {
    for (const category of (children.get(parent) ?? []).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))) {
      sorted.push(category)
      visit(category.id)
    }
  }

  visit(null)

  return sorted
}

/**
 * Every collection and category of the store, with their banners, in the store locale the client sends, and how many
 * products each category has. The routes are called through the client's `fetch`, whose requests take a signal, which
 * the SDK's list methods don't pass on
 */
export const loadCatalog = async (client: CatalogClient, { signal }: CatalogRequestOptions = {}): Promise<Catalog> => {
  const [collections, categories] = await Promise.all([
    readAll(async (offset) => {
      const { collections, count } = await client.client.fetch<HttpTypes.StoreCollectionListResponse>('/store/collections', {
        query: { fields: 'id,handle,title,metadata', limit: PAGE_SIZE, offset },
        signal
      })

      return { items: collections, count }
    }),
    readAll(async (offset) => {
      const { product_categories, count } = await client.client.fetch<HttpTypes.StoreProductCategoryListResponse>('/store/product-categories', {
        query: { fields: 'id,handle,name,description,rank,parent_category_id,metadata', limit: PAGE_SIZE, offset },
        signal
      })

      return { items: product_categories, count }
    })
  ])

  // The counts only hide empty categories: without them, every category is kept rather than the catalog failing
  const counts = categories.length
    ? await withTimeout(signal => loadCategoryCounts(client, {}, categories.length, { signal }), COUNTS_TIMEOUT, signal).catch(() => undefined)
    : new Map<string, number>()

  return {
    collections: collections.map((collection: HttpTypes.StoreCollection): CatalogEntry => ({
      kind: 'collection',
      id: collection.id,
      handle: collection.handle,
      title: collection.title,
      image: banner(collection.metadata, 'image'),
      portraitImage: banner(collection.metadata, 'portrait_image')
    })),
    categories: sortByTree(categories).map((category: HttpTypes.StoreProductCategory): CatalogEntry => ({
      kind: 'category',
      id: category.id,
      handle: category.handle,
      title: category.name,
      description: category.description || undefined,
      image: banner(category.metadata, 'image'),
      portraitImage: banner(category.metadata, 'portrait_image'),
      parentId: category.parent_category_id ?? undefined,
      productCount: counts ? counts.get(category.id) ?? 0 : undefined
    })),
    counted: !!counts
  }
}

/** A product tag, its text translated in the store locale of the request */
export interface CatalogTag {
  id: string
  value: string
}

/**
 * Every product tag of the store, in the store locale the client sends, which labels the tag filter: the search index
 * only holds their ids
 */
export const loadProductTags = (client: CatalogClient, { signal }: CatalogRequestOptions = {}) => readAll(async (offset) => {
  const { product_tags, count } = await client.client.fetch<HttpTypes.StoreProductTagListResponse>('/store/product-tags', {
    query: { fields: 'id,value', limit: PAGE_SIZE, offset },
    signal
  })

  return { items: product_tags.map((tag): CatalogTag => ({ id: tag.id, value: tag.value })), count }
})

/** The entry `/collections/<handle>` shows: a collection when one has the handle, else a category */
export const findCatalogEntry = (catalog: Catalog | null | undefined, handle: string | undefined) => handle
  ? catalog?.collections.find(entry => entry.handle === handle) ?? catalog?.categories.find(entry => entry.handle === handle)
  : undefined

/** What a main menu item needs to be told apart, see `MenuItem` */
interface MenuLink {
  kind: string
  handle?: string
  children: MenuLink[]
}

/** The handles of the main menu's `/collections/<handle>` items, in menu order */
export const menuCollectionHandles = (menu?: MenuLink[] | null) =>
  (menu ?? []).flatMap(item => item.kind === 'collection' && item.handle ? [item.handle] : [])

/**
 * A category at the top level of the tree with at least one product, which the home page and the menus can offer. One
 * whose count is unknown is offered
 */
export const isOfferedCategory = (entry: CatalogEntry) => entry.kind === 'category' && !entry.parentId && entry.productCount !== 0

/**
 * The departments, like Men or Women: the categories the main menu links to, in menu order. The types, like Tops or
 * Shoes, which cross them: every other top-level category that has products, minus the handles of `hidden`, in the order
 * of their rank.
 * Departments and types cross each other rather than nest, so a nested category, like Polo under Tops, is neither: it
 * shows no tab and no link, and its products are found through the department and the type they are in.
 * A department is kept even when it is empty or nested: the store owner put it in the menu, and the menu shows the item
 * whatever the catalog says, so its panel and page stay reachable, with no products. Taking it out of the menu is how
 * to hide it
 */
export const catalogSections = (catalog: Catalog | null | undefined, menu: MenuLink[] | null | undefined, hidden: string[]) => {
  const linked = menuCollectionHandles(menu)
  const categories = catalog?.categories ?? []

  return {
    departments: linked.flatMap(handle => categories.find(category => category.handle === handle) ?? []),
    types: categories.filter(category => isOfferedCategory(category) && !linked.includes(category.handle) && !hidden.includes(category.handle))
  }
}

/**
 * Entries in the order of the sub-items of the main menu's `/collections` item, the others after them in their own
 * order, since the Store API has no manual sort for collections
 */
export const sortByMenu = <T extends { handle: string }>(entries: T[], menu?: MenuLink[] | null) => {
  const order = menuCollectionHandles(menu?.find(item => item.kind === 'collections')?.children)

  const rank = (entry: T) => order.includes(entry.handle) ? order.indexOf(entry.handle) : order.length

  return [...entries].sort((a, b) => rank(a) - rank(b))
}

/** The filter of `GET /store/products` for the products of a collection or a category */
export const catalogEntryFilter = (entry: CatalogEntry) => entry.kind === 'collection'
  ? { collection_id: entry.id }
  : { category_id: entry.id }

export interface ProductCardQuery {
  category_id?: string | string[]
  collection_id?: string | string[]
  /**
   * Only these products, in this order. A product that doesn't exist or isn't published is left out, and an empty list
   * makes no request
   */
  id?: string[]
  /** The Store API returns 50 by default */
  limit?: number
  /** A product field, `-` first for descending order. Newest first by default */
  order?: string
}

/**
 * The cards of a list of products in a market: its region and country for the calculated prices, its store locale for
 * the translated text, which the client sends
 */
export const loadProductCards = async (client: CatalogClient, market: Market, query: ProductCardQuery = {}, { signal }: CatalogRequestOptions = {}) => {
  if (query.id && !query.id.length) return []

  const { products } = await client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
    query: {
      ...query,
      limit: query.limit ?? query.id?.length,
      order: query.order ?? '-created_at',
      region_id: market.regionId,
      country_code: market.countryCode,
      fields: PRODUCT_CARD_FIELDS
    },
    signal
  })

  const cards = products.map(toProductCard)

  if (!query.id) return cards

  // The Store API returns them in its own order
  const byId = new Map(cards.map(card => [card.id, card]))

  return query.id.flatMap(id => byId.get(id) ?? [])
}

/** The newest product of an entry, whose thumbnail stands in for a missing banner, see `coverImages` */
export const loadFirstProduct = async (client: CatalogClient, entry: CatalogEntry, fields = 'id,handle,title,thumbnail', { signal }: CatalogRequestOptions = {}) => {
  const { products } = await client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
    query: { ...catalogEntryFilter(entry), fields, limit: 1, order: '-created_at' },
    signal
  })

  return products[0]
}

/** The images of an entry: its banners, else the thumbnail of its first product, on every screen */
export const coverImages = (entry: CatalogEntry, firstProduct?: Pick<HttpTypes.StoreProduct, 'thumbnail'> | null) => ({
  image: entry.image ?? firstProduct?.thumbnail ?? undefined,
  portraitImage: entry.image ? entry.portraitImage : undefined
})

interface SearchFacetValue {
  value: string
  count: number
}

interface SearchResponse {
  results: {
    hits: { id: string }[]
    facets?: Record<string, { type: string, values?: SearchFacetValue[] }>
    metadata: { count: number | null }
  }[]
}

/**
 * How many products each category has among the products that match `filters`, from the `category_ids` facet of the
 * search index, see `api/README.md`. The facet counts departments and types together. `limit` must cover every category
 * the products can have, the index returns 10 values without one
 */
export const loadCategoryCounts = async (client: CatalogClient, filters: Record<string, unknown>, limit: number, { signal }: CatalogRequestOptions = {}) => {
  const { results } = await client.client.fetch<SearchResponse>('/store/search', {
    method: 'POST',
    signal,
    body: {
      entity: 'product',
      filters,
      pagination: { take: 0 },
      search_options: { count: 'none', facets: [{ field: 'category_ids', limit: Math.max(limit, 1) }] }
    }
  })

  return new Map((results[0]?.facets?.category_ids?.values ?? []).map(({ value, count }) => [value, count]))
}

/** The types that have at least one product in a department, in the order of `types` */
export const loadDepartmentTypes = async (client: CatalogClient, department: CatalogEntry, types: CatalogEntry[], catalog: Catalog, options: CatalogRequestOptions = {}) => {
  const counts = await loadCategoryCounts(client, { category_ids: department.id }, catalog.categories.length, options)

  return types.filter(type => type.id !== department.id && (counts.get(type.id) ?? 0) > 0)
}
