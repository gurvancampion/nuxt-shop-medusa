// The homepage, the catalog pages, `llms.txt`, `llms-full.txt` and `openapi.json` are the same for every visitor. Their
// `cache` rule in `routeRules` keeps them in the browser for two minutes, so a page cached before a deploy soon stops
// pointing at chunks that are gone. The CDN keeps them for an hour and refreshes them in the background.
// The CDN's TTL is set here rather than in `routeRules`, which would put it on every response of a path, the error pages
// included
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    if (event.method !== 'GET' && event.method !== 'HEAD') return

    // Nuxt renders a page's error page with a request of its own, `/__nuxt_error?url=<page>`, which carries the page's
    // headers. A cached page's error page has no cookie, so it's rendered like the page, its HTML the same for every
    // visitor, and the browser reads the cookies once it has hydrated. Without this, the cookie consent banner showed
    // in its HTML for a visitor who already chose, which the browser then hid: a hydration mismatch. An error page with
    // no cookie for another reason, like a first visit, renders the same either way
    if (event.path.startsWith('/__nuxt_error') && !event.node.req.headers.cookie) {
      event.context.cached = true
      return
    }

    if (!getRouteRules(event).cache) return

    // Nothing rendered here may depend on the visitor: the cart, the customer session and the market cookie are read
    // in the browser instead
    delete event.node.req.headers.cookie
    event.context.cached = true

    setResponseHeader(event, 'cdn-cache-control', 'public, max-age=3600, stale-while-revalidate=86400')
  })

  // Account, cart, search and checkout pages send `no-store` from `routeRules`, their errors too. Nitro gives every
  // 404, and an error whose `cache-control` came from a route rule, `no-cache` instead. Nuxt then renders the error
  // page with a request of its own, `/__nuxt_error?url=<page>`, and copies that render's headers over the error
  // response's: an account, cart, search or checkout page's error page says `no-store` there. Errors of every other
  // route keep Nitro's headers
  nitroApp.hooks.hook('render:response', (response, { event }) => {
    if (!event.path.startsWith('/__nuxt_error')) return

    const { url } = getQuery(event)

    if (typeof url === 'string' && isPrivatePath(url)) response.headers = { ...response.headers, 'cache-control': 'no-store' }
  })

  // An error page stays out of the CDN, and one that failed to render out of the browser too
  nitroApp.hooks.hook('error', (error, { event }) => {
    if (!event) return

    removeResponseHeader(event, 'cdn-cache-control')

    const status = (error as { statusCode?: number }).statusCode ?? 500

    if (status >= 500) setResponseHeader(event, 'cache-control', 'no-store')
  })
})

// `/account` and `/checkout` and the pages under them, `/cart` and `/search`, in the default market or a market's prefix,
// like `/fr-fr/account/orders` or `/fr-fr/search?q=robe`: the paths of the `no-store` rules in `routeRules`
const isPrivatePath = (url: string) => /^\/(?:[a-z]{2,3}-[a-z]{2}\/)?(?:account(?:[/?#]|$)|cart(?:[/?#]|$)|search(?:[?#]|$)|checkout(?:[/?#]|$))/.test(url)
