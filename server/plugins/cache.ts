// Catalog pages look the same for every visitor without a cart, so the CDN keeps them for a minute and refreshes them
// in the background. The homepage stays out since it can redirect to the visitor's market.
// Set here rather than in `routeRules`, which Vercel applies at the edge to every response of a path, personalized or
// not. `swr` and `isr` would also cache the carts on the server
const CATALOG = /^(?:\/[a-z]{2}-[a-z]{2})?\/(?:products|collections|pages|policies|blogs)(?:[/?]|$)/

export default defineNitroPlugin((nitroApp) => {
  // A cart or a signed in customer changes the header, and both are read in sub-requests Hydrogen can't trace to the page
  const session = useRuntimeConfig().shopify?.clients?.customerAccount?.session?.name || '__Host-session'

  nitroApp.hooks.hook('request', (event) => {
    if ((event.method === 'GET' || event.method === 'HEAD') && CATALOG.test(event.path) && !getCookie(event, 'cart') && !getCookie(event, session)) {
      setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=3600')
    }
  })

  // Nitro's error handler only replaces the header above on a 404, so a page that failed to render would be cached too
  nitroApp.hooks.hook('error', (error, { event }) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500

    if (event && status >= 500) setResponseHeader(event, 'cache-control', 'no-store')
  })

  // On a rendered page, the i18n cookie only repeats the locale of the URL, and the browser sets it again while hydrating.
  // Hydrogen treats any response setting a cookie as personalized, so sending it would keep every first visit out of the cache
  nitroApp.hooks.hook('render:response', (response, { event }) => {
    if (response.statusCode && response.statusCode >= 300) return

    const cookies = event.node.res.getHeader('set-cookie')

    if (!cookies) return

    const kept = [cookies].flat().map(String).filter(cookie => !cookie.startsWith('i18n_redirected='))

    if (kept.length) event.node.res.setHeader('set-cookie', kept)
    else event.node.res.removeHeader('set-cookie')
  })
})
