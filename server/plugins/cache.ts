// The homepage, the catalog pages, `llms.txt` and `llms-full.txt` are the same for every visitor. On Vercel, they're ISR
// pages rendered again every hour, see `routeRules`. Elsewhere, the CDN keeps them for a minute and refreshes them in the
// background.
// The TTL is set here rather than in `routeRules`, which Vercel applies at the edge to every response of a path, the
// error pages included
const CACHEABLE = /^(?:\/[a-z]{2}-[a-z]{2})?(?:\/(?:products|collections|pages|policies|blogs)(?:[/?]|$)|\/llms(?:-full)?\.txt(?:\?|$)|\/?(?:\?|$))/

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    if (event.method !== 'GET' && event.method !== 'HEAD') return

    const { isr } = getRouteRules(event)

    if (!isr && !CACHEABLE.test(event.path)) return

    // Nothing rendered here may depend on the visitor: the cart, the customer session and the market cookie are read
    // in the browser instead
    delete event.node.req.headers.cookie
    event.context.cached = true

    // ISR stores a 404 whatever its headers say and ignores `Vary`. Vercel's routes already redirect the agents that
    // prefer markdown to `/raw`, so the error page here is the HTML one even for `Accept: */*`
    if (isr) event.node.req.headers.accept = 'text/html'
    else setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=3600')
  })

  // Nitro's error handler only replaces the header above on a 404, so a page that failed to render would be cached too,
  // like one Shopify throttled with a 429
  nitroApp.hooks.hook('error', (error, { event }) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500

    if (event && status !== 404) setResponseHeader(event, 'cache-control', 'no-store')
  })
})
