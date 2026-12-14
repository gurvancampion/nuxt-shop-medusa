import type { HttpTypes } from '@medusajs/types'
import type { CatalogClient } from '#shared/utils/medusa'

// Every product, collection and category of the store, page by page, for what lists the whole store: the sitemap and
// `llms.txt`. The Store API has no limit of its own on a page, which the storefront keeps at 100, so a large catalog
// is a few requests more rather than one answer that grows with it

/** The page size of the lists, like the catalog's, see `loadCatalog` */
const PAGE_SIZE = 100

/** How long reading the whole store may take, in seconds */
export const STORE_INDEX_TIMEOUT = 30

const readPages = async <T>(load: (offset: number) => Promise<{ items: T[], count: number }>) => {
  const all: T[] = []

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { items, count } = await load(offset)

    all.push(...items)

    if (!items.length || all.length >= count) return all
  }
}

/**
 * Every published product of the publishable key's sales channel, with `fields`, by id so that a product added while
 * the pages are read can't move another one to a page already read
 */
export const loadStoreProducts = (client: CatalogClient, fields: string, signal?: AbortSignal) => readPages(async (offset) => {
  const { products, count } = await client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
    query: { fields, limit: PAGE_SIZE, offset, order: 'id' },
    signal
  })

  return { items: products, count }
})

/** Every collection, with `fields` */
export const loadStoreCollections = (client: CatalogClient, fields: string, signal?: AbortSignal) => readPages(async (offset) => {
  const { collections, count } = await client.client.fetch<HttpTypes.StoreCollectionListResponse>('/store/collections', {
    query: { fields, limit: PAGE_SIZE, offset, order: 'id' },
    signal
  })

  return { items: collections, count }
})

/** Every category, with `fields` */
export const loadStoreCategories = (client: CatalogClient, fields: string, signal?: AbortSignal) => readPages(async (offset) => {
  const { product_categories, count } = await client.client.fetch<HttpTypes.StoreProductCategoryListResponse>('/store/product-categories', {
    query: { fields, limit: PAGE_SIZE, offset, order: 'id' },
    signal
  })

  return { items: product_categories, count }
})

/** Whether the storefront has a backend. Built without one, it has a single market and no catalog, see `nuxt.config.ts` */
export const hasServerBackend = (event: Parameters<typeof useRuntimeConfig>[0]) => !!useRuntimeConfig(event).public.medusa.backendUrl
