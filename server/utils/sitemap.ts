import type { H3Event } from 'h3'
import type { SitemapUrlInput } from '#sitemap/types'
import type { CatalogEntry } from '#shared/utils/catalog'

import { queryCollection } from '@nuxt/content/server'
import { defaultMarket } from '#markets'
import { toMenuLinks } from '#shared/menu-kind'

// The store's pages in the sitemap: every product, collection and category, each department's types, and every blog,
// article, page and policy, as paths of the default market. `@nuxtjs/sitemap` adds each market's prefix and the
// `hreflang` alternates, splits them into one sitemap per market under `/sitemap_index.xml`, and lists the template's
// own pages, like the home page, all products and the blogs. See `server/plugins/sitemap.ts`

/** A path of the default market, which the sitemap repeats in every market, see `_i18nTransform` */
const entry = (loc: string, lastmod?: string | null): SitemapUrlInput => ({ loc, ...lastmod && { lastmod }, _i18nTransform: true })

const segment = (value: string) => encodeURIComponent(value)

/**
 * The catalog's paths with their last change: a product's, a collection's and a category's `updated_at`. A department
 * crossed with a type, like `/collections/men/tops`, has none: it changes with its products. Read without a customer
 * and in the default market, since every market has the same products, collections and categories.
 * Cached for an hour and refreshed in the background, so a crawler fetching every market's sitemap, or each sitemap
 * after the module's own cache expires, doesn't walk the whole catalog each time. A walk that fails isn't cached: the
 * last good one is served while it lasts, and the sitemap is an error without one, see `server/plugins/sitemap.ts`
 */
const loadCatalogUrls = defineCachedFunction(async (event: H3Event): Promise<SitemapUrlInput[]> => {
  const client = useServerCatalogClient(event, defaultMarket)

  return withTimeout(async (signal) => {
    const [collections, categories, products, menu] = await Promise.all([
      loadStoreCollections(client, 'id,handle,updated_at', signal),
      loadStoreCategories(client, 'id,handle,parent_category_id,updated_at', signal),
      loadStoreProducts(client, 'id,handle,updated_at', signal),
      queryCollection(event, 'menus').first()
    ])

    // How many products each category has, which tells types from empty categories, like the menus and the tabs
    const counts = categories.length ? await loadCategoryCounts(client, {}, categories.length, { signal }) : new Map<string, number>()

    const catalog = {
      collections: [],
      categories: categories.map((category): CatalogEntry => ({
        kind: 'category',
        id: category.id,
        handle: category.handle,
        title: category.handle,
        parentId: category.parent_category_id ?? undefined,
        productCount: counts.get(category.id) ?? 0
      })),
      counted: true
    }

    const { departments, types } = catalogSections(catalog, toMenuLinks(menu?.['main-menu'], defaultMarket.language, defaultMarket.language), useAppConfig().store.collection.hidden)
    const departmentTypes = await Promise.all(departments.map(async department => ({
      department,
      types: await loadDepartmentTypes(client, department, types, catalog, { signal })
    })))

    const departmentIds = new Set(departments.map(department => department.id))

    return [
      ...collections.map(collection => entry(`/collections/${segment(collection.handle)}`, collection.updated_at)),
      // A category's page lists its products, an empty one only when it's a department the menu links to
      ...categories
        .filter(category => departmentIds.has(category.id) || (counts.get(category.id) ?? 0) > 0)
        .map(category => entry(`/collections/${segment(category.handle)}`, category.updated_at)),
      ...departmentTypes.flatMap(({ department, types }) => types.map(type => entry(`/collections/${segment(department.handle)}/${segment(type.handle)}`))),
      ...products.map(product => entry(`/products/${segment(product.handle)}`, product.updated_at))
    ]
  }, STORE_INDEX_TIMEOUT)
}, {
  name: 'sitemap-catalog-urls',
  maxAge: 60 * 60,
  swr: true,
  getKey: () => 'all'
})

/**
 * The content's paths: every blog, article, page and policy of the default market's language, which has every file, so
 * each path exists in every market. Articles change on their `date`, pages and policies have no date
 */
const loadContentUrls = async (event: H3Event): Promise<SitemapUrlInput[]> => {
  const { language } = defaultMarket
  const [blogs, articles, pages, policies] = await Promise.all([
    listBlogs(event, language),
    listArticles(event, language),
    listPages(event, language, 'pages'),
    listPages(event, language, 'policies')
  ])

  return [
    ...blogs.map(blog => entry(`/blogs/${blog.handle}`, articles.find(article => article.blog === blog.handle)?.date)),
    ...articles.map(article => entry(`/blogs/${article.blog}/${article.handle}`, article.date)),
    ...pages.map(page => entry(`/pages/${page.handle}`)),
    ...policies.map(policy => entry(`/policies/${policy.handle}`))
  ]
}

/**
 * Every store path of the sitemap. Without a backend, as built in CI, the content's only. With one that fails or
 * doesn't answer, an error, so neither the module nor a CDN keeps a sitemap without its catalog
 */
export const loadSitemapUrls = async (event: H3Event) => {
  const [catalog, content] = await Promise.all([
    hasServerBackend(event) ? loadCatalogUrls(event) : [],
    loadContentUrls(event)
  ])

  return [...catalog, ...content]
}
