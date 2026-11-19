// The homepage and catalog pages look the same for every visitor without a cart, so the CDN keeps them for a minute and
// refreshes them in the background.
// Set here rather than in `routeRules`, which Vercel applies at the edge to every response of a path, personalized or
// not. `swr` and `isr` would also cache the carts on the server
const CACHEABLE = /^(?:\/[a-z]{2}-[a-z]{2})?(?:\/(?:products|collections|pages|policies|blogs)(?:[/?]|$)|\/?(?:\?|$))/

export default defineNitroPlugin((nitroApp) => {
  // A cart or a signed in customer changes the header, and both are read in sub-requests Hydrogen can't trace to the page
  const session = useRuntimeConfig().shopify?.clients?.customerAccount?.session?.name || '__Host-session'

  nitroApp.hooks.hook('request', (event) => {
    if ((event.method === 'GET' || event.method === 'HEAD') && CACHEABLE.test(event.path) && !getCookie(event, 'cart') && !getCookie(event, session)) {
      setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=3600')
    }
  })

  // Nitro's error handler only replaces the header above on a 404, so a page that failed to render would be cached too
  nitroApp.hooks.hook('error', (error, { event }) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500

    if (event && status >= 500) setResponseHeader(event, 'cache-control', 'no-store')
  })
})
