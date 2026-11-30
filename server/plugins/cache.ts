// The homepage, the catalog pages, `llms.txt`, `llms-full.txt` and `openapi.json` are the same for every visitor. Their
// `cache` rule in `routeRules` keeps them in the browser for two minutes, so a page cached before a deploy soon stops
// pointing at chunks that are gone. The CDN keeps them for an hour and refreshes them in the background.
// The CDN's TTL is set here rather than in `routeRules`, which Vercel applies at the edge to every response of a path,
// the error pages included
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    if (event.method !== 'GET' && event.method !== 'HEAD') return

    if (!getRouteRules(event).cache) return

    // Nothing rendered here may depend on the visitor: the cart, the customer session and the market cookie are read
    // in the browser instead
    delete event.node.req.headers.cookie
    event.context.cached = true

    setResponseHeader(event, 'cdn-cache-control', 'public, max-age=3600, stale-while-revalidate=86400')
  })

  // An error page stays out of the CDN, and one that failed to render out of the browser too
  nitroApp.hooks.hook('error', (error, { event }) => {
    if (!event) return

    removeResponseHeader(event, 'cdn-cache-control')

    const status = (error as { statusCode?: number }).statusCode ?? 500

    if (status >= 500) setResponseHeader(event, 'cache-control', 'no-store')
  })
})
