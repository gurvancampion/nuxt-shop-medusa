import type { H3Event } from 'h3'

const SITEMAP_TYPES = {
  products: 'PRODUCT',
  collections: 'COLLECTION',
  pages: 'PAGE'
} as const

// Shopify's sitemap pages are fetched a few at a time, a large catalog has hundreds of them
const CONCURRENCY = 4

// Every product, collection, page, blog, article and policy of the store, as paths of the default market.
// `@nuxtjs/sitemap` adds each market's prefix and the `hreflang` alternates, and lists the template's own pages.
// Cached for an hour and refreshed in the background, so a crawler fetching every market's sitemap, or anyone calling
// this route, doesn't walk the whole catalog each time
const getStoreUrls = defineCachedFunction(async (event: H3Event) => {
  const storefront = useStorefront(event)

  const resources = await Promise.all(Object.entries(SITEMAP_TYPES).map(async ([path, type]) => {
    const { data } = await storefront.request(`#graphql
      query SitemapPagesCount($type: SitemapType!) {
        sitemap(type: $type) {
          pagesCount {
            count
          }
        }
      }
    `, {
      variables: { type }
    })

    const fetchPage = (page: number) => storefront.request(`#graphql
      query SitemapResources($type: SitemapType!, $page: Int!) {
        sitemap(type: $type) {
          resources(page: $page) {
            items {
              handle
              updatedAt
            }
          }
        }
      }
    `, {
      variables: { type, page }
    })

    const count = data?.sitemap.pagesCount?.count ?? 0
    const pages: Awaited<ReturnType<typeof fetchPage>>[] = []

    for (let page = 1; page <= count; page += CONCURRENCY) {
      pages.push(...await Promise.all(Array.from({ length: Math.min(CONCURRENCY, count - page + 1) }, (_, index) => fetchPage(page + index))))
    }

    return pages.flatMap(({ data }) => (data?.sitemap.resources?.items ?? []).map(({ handle, updatedAt }) => ({
      loc: `/${path}/${handle}`,
      lastmod: updatedAt
    })))
  }))

  const { data } = await storefront.request(`#graphql
    query SitemapContent {
      blogs(first: 250) {
        nodes {
          handle
          articles(first: 250) {
            nodes {
              handle
              publishedAt
            }
          }
        }
      }
      shop {
        privacyPolicy { handle }
        refundPolicy { handle }
        shippingPolicy { handle }
        termsOfService { handle }
      }
    }
  `)

  return [
    ...resources.flat(),
    ...(data?.blogs.nodes ?? []).flatMap(blog => [
      { loc: `/blogs/${blog.handle}` },
      ...blog.articles.nodes.map(article => ({ loc: `/blogs/${blog.handle}/${article.handle}`, lastmod: article.publishedAt }))
    ]),
    ...Object.values(data?.shop ?? {}).flatMap(policy => policy?.handle ? [{ loc: `/policies/${policy.handle}` }] : [])
  ].map(entry => ({ ...entry, _i18nTransform: true }))
}, {
  name: 'sitemap-store-urls',
  maxAge: 60 * 60,
  getKey: () => 'all'
})

export default defineSitemapEventHandler(event => getStoreUrls(event))
