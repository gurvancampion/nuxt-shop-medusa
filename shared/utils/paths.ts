/**
 * Paths written another way than the one a page has, like `/%63heckout`, `//checkout`, `/\checkout` or
 * `/%66r-fr/checkout`. Nuxt's server decodes a path once before it routes it, every escape but `%2F`, and the browser's
 * router doesn't: such a path rendered a page on the server and a 404 once hydrated, and a check on the raw path, like
 * "is this checkout?", missed it. `normalizePath` writes a path the way the server routes it, so the server and the
 * browser read the same path:
 * - the escapes of printable ASCII characters decoded once, like `%63` to `c`, except `%25`: a double-encoded path,
 *   like `/%2563heckout`, stays itself, as it does for the router. `%2F` too, unless `slashes`
 * - a backslash read as a slash, like browsers do
 * - repeated slashes as one
 *
 * It never throws: a malformed escape, like `/%checkout` or `%E0%A4%A`, and every other escape stay as they are. The
 * server redirects such a path when it's a private page's, see `server/middleware/private-paths.ts`
 */
export const normalizePath = (path: string, { slashes = false } = {}) => path
  .replace(/%(2[1-46-9a-f]|[3-6][0-9a-f]|7[0-9a-e])/gi, (escape, hex: string) =>
    !slashes && hex.toLowerCase() === '2f' ? escape : String.fromCharCode(Number.parseInt(hex, 16)))
  .replace(/\\/g, '/')
  .replace(/\/{2,}/g, '/')

/**
 * Whether a URL is checkout's: `/checkout` and anything under it, in the default market or a market's prefix, like
 * `/fr-fr/checkout/confirmation/order_01…`, with or without a query, a hash or a trailing slash, and whether a page
 * matches it or not. However it's written, see `normalizePath`: `/%63heckout`, `//checkout/x` and `/checkout%2Fx` are
 * checkout's, `/%2563heckout` isn't. For what must hold on every checkout URL, its 404s included, where a route's `meta`
 * isn't there: no agent tool and checkout's layout, see `app/layouts/checkout.vue`, and `no-store`, see
 * `server/plugins/cache.ts`. In any letter case, like the router's matching
 */
export const isCheckoutPath = (url: string) => /^\/(?:[a-z]{2,3}-[a-z]{2}\/)?checkout(?:[/?#]|$)/i.test(normalizePath(url, { slashes: true }))
