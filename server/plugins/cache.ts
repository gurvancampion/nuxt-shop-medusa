import type { OutgoingHttpHeader, OutgoingHttpHeaders, ServerResponse } from 'node:http'
import type { H3Event } from 'h3'

// The homepage, the catalog pages, `llms.txt`, `llms-full.txt` and `openapi.json` are the same for every visitor. Their
// `cache` rule in `routeRules` keeps them in the browser for two minutes, so a page cached before a deploy soon stops
// pointing at chunks that are gone. The CDN keeps them for an hour and refreshes them in the background.
// The CDN's TTL is set here rather than in `routeRules`, which would put it on every response of a path, the error pages
// included
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    keepErrorsOutOfCaches(event.node.res)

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

    if (!getRouteRules(event).cache && !isCachedPageMarkdown(event.path)) return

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

// `/account` and the pages under it, `/cart` and `/search`, in the default market or a market's prefix, like
// `/fr-fr/account/orders` or `/fr-fr/search?q=robe`, and checkout's URLs, see `isCheckoutPath`: the paths of the
// `no-store` rules in `routeRules`
const isPrivatePath = (url: string) => isCheckoutPath(url) || /^\/(?:[a-z]{2,3}-[a-z]{2}\/)?(?:account(?:[/?#]|$)|cart(?:[/?#]|$)|search(?:[?#]|$))/.test(url)

/**
 * The CDN's hour is set when the request starts, before anyone knows what the response will be, see above. It's taken
 * off a response the CDN must not keep, once the status line is written, whichever handler writes it and whatever
 * headers it passes along:
 * - a temporary redirect, 302, 303 or 307, like the 307 `nuxt-agent-discovery` sends a page asked for as markdown with
 *   `Accept: text/markdown` to. A CDN that doesn't key on `Vary` would otherwise send every visitor of the page there
 * - a 4xx a route sends without throwing, like the 404 of a page's markdown version that the module passes on
 * - a 2xx that says not to keep it: `no-store`, `no-cache` or `private`, in any case, like a page rendered without part
 *   of its data
 * - a 5xx, which also gets `no-store`, like the errors above: the module sends a markdown version that failed with
 *   `no-cache`, which would still let a cache store it
 * A permanent redirect, 301 or 308, and a 304 keep it, like the CDN keeps the response they stand for. `beforeResponse`
 * can't do this: a redirect sent with `sendRedirect` and the error handler's responses skip it
 */
const keepErrorsOutOfCaches = (response: ServerResponse) => {
  const writeHead = response.writeHead

  response.writeHead = function (this: ServerResponse, statusCode: number, ...rest: unknown[]) {
    // `writeHead(status, message?, headers?)`, the headers an object or a flat list of names and values. They're set
    // here like `writeHead` sets them, so the check below sees them and its changes aren't overridden by them
    const message = typeof rest[0] === 'string' ? rest[0] : undefined
    const headers = (message === undefined ? rest[0] : rest[1]) as OutgoingHttpHeaders | OutgoingHttpHeader[] | undefined

    // A list `writeHead` refuses, with a name and no value, is left to it to refuse
    if (Array.isArray(headers) && headers.length % 2) return writeHead.call(this, statusCode, ...rest as [])

    if (Array.isArray(headers)) {
      for (let index = 0; index < headers.length; index += 2) this.removeHeader(String(headers[index]))
      for (let index = 0; index < headers.length; index += 2) {
        const value = headers[index + 1]!

        if (headers[index]) this.appendHeader(String(headers[index]), typeof value === 'number' ? String(value) : value)
      }
    } else if (headers) {
      for (const name of Object.keys(headers)) {
        if (name) this.setHeader(name, headers[name]!)
      }
    }

    if (statusCode >= 500) this.setHeader('cache-control', 'no-store')

    const cacheControl = String(this.getHeader('cache-control') ?? '')
    const kept = statusCode === 301 || statusCode === 304 || statusCode === 308
      || (statusCode < 300 && !/\b(?:no-store|no-cache|private)\b/i.test(cacheControl))

    if (!kept) this.removeHeader('cdn-cache-control')

    return (writeHead as (this: ServerResponse, statusCode: number, statusMessage?: string) => ServerResponse).call(this, statusCode, message)
  } as ServerResponse['writeHead']
}

// A page's markdown version, like `/fr-fr/index.md` or `/blogs.md`, is kept like the page. Most match the page's rule
// already, like `/products/**`; the home page's and the blogs page's don't. A rule of their own in `routeRules` would
// also ship to the browser, which gets every `cache` rule to know which pages have a payload, for every market.
// A markdown version whose own rule says `cache: false`, like the search results' `/raw/search.md` in every market, isn't
// kept, whatever its page's rule: `/raw/search` would read the rule of `/raw/**`
const isCachedPageMarkdown = (url: string) => {
  const path = url.split('?')[0]!

  if (!path.endsWith('.md') || routeRulesOf(path).cache === false) return false

  return !!routeRulesOf(path.slice(0, -3).replace(/\/index$/, '') || '/').cache
}

// Nitro reads a path's rules from an event, its `path` and `context` only
const routeRulesOf = (path: string) => getRouteRules({ path, context: {} } as H3Event)
