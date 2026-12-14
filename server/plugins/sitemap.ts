import type { H3Event } from 'h3'

// The store's paths join the template's own pages in every market's sitemap, see `loadSitemapUrls`. They're added here
// rather than fetched from a route of the storefront, the module's `sources`: a source that fails is left out and the
// module then caches the sitemap without it for ten minutes, as if the catalog were empty. An error here fails the
// sitemap instead, which no cache keeps, see `server/plugins/cache.ts`, so a crawler tries again
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('sitemap:sources', async (ctx) => {
    ctx.sources.push({
      context: { name: 'store', description: 'Products, collections, categories, blogs, articles, pages and policies' },
      // The module types its hooks for both Nitro 2 and `nuxt/server`, this template runs on Nitro 2
      urls: await loadSitemapUrls(ctx.event as unknown as H3Event)
    })
  })
})
