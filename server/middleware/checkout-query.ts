import { isCartId } from '#shared/cart'

// The queries checkout's URLs keep, before anything else handles them. A payment that left the site, like a bank's
// page, comes back to checkout's return route with Stripe's parameters added, the payment intent's id and client
// secret among them, see `app/pages/checkout/return.vue`. Nothing uses them: Medusa reads the payment from Stripe when
// it completes the cart. They're taken off before any page renders and before any other redirect, so the client
// secret is never in a page, its payload, a `Location` header, an error page or the history entry it leaves.
//
// On a checkout URL, written however, see `normalizePath`, `/checkout//return` and `/checkout/return;x=1` included:
// - the return route keeps only a valid `cart_id`, and loses anything after a `;` in its path
// - `/checkout` keeps its own parameters, like `step`, without Stripe's
// - any other, like a confirmation or a path no page matches, keeps no query, so an error page never echoes one
// The redirect, a 303 with `no-store` and `no-referrer` like every checkout URL, goes to the path the server reads,
// with what's kept: written that way, it's its own target, so nothing loops
const STRIPE_PARAMETERS = new Set([
  'payment_intent', 'payment_intent_client_secret', 'setup_intent', 'setup_intent_client_secret', 'redirect_status',
  'source', 'source_client_secret', 'source_redirect_slug', 'source_type', 'client_secret'
])

const MARKET = String.raw`(?:/[a-z]{2,3}-[a-z]{2})?`
const RETURN_PATH = new RegExp(String.raw`^${MARKET}/checkout/return/?$`, 'i')
const CHECKOUT_PATH = new RegExp(String.raw`^${MARKET}/checkout/?$`, 'i')

// A character a URL can't hold as it is, like `<` or `"`, back to its escape, see `server/middleware/private-paths.ts`
const escapePath = (path: string) => path.replace(/[^\w\-.~!$&'()*+,;=:@/%]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)

export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return

  // The path as the browser sent it: h3 has already decoded `event.path`
  const raw = event.node.req.originalUrl || event.node.req.url || event.path
  const index = raw.indexOf('?')
  const pathname = index < 0 ? raw : raw.slice(0, index)
  const search = index < 0 ? '' : raw.slice(index + 1)
  const path = normalizePath(pathname)
  const routed = path.split(';')[0]!

  // Payloads under checkout included, like `/checkout/return/_payload.json`: checkout's pages are never prerendered,
  // so nothing asks for one with a query
  if (!isCheckoutPath(routed)) return

  const query = new URLSearchParams(search)
  let target = path
  let kept: URLSearchParams

  if (RETURN_PATH.test(routed)) {
    const cartId = query.get('cart_id')

    target = routed
    kept = new URLSearchParams(isCartId(cartId) ? { cart_id: cartId } : {})

    // Stripe says the payment went through: the page records it, so checkout never offers to pay this cart again, even
    // when the order then fails and Medusa deletes the session, see `PAID_RETURN_COOKIE`. Written by hand, the flag
    // only makes this browser say a cart whose id it has is paid: it moves no money
    if (isCartId(cartId) && query.get('redirect_status') === 'succeeded') {
      setCookie(event, PAID_RETURN_COOKIE, cartId, { path: escapePath(target), maxAge: 600, sameSite: 'lax', secure: getRequestProtocol(event) === 'https' })
    }
  } else if (CHECKOUT_PATH.test(path)) {
    kept = new URLSearchParams([...query].filter(([key]) => !STRIPE_PARAMETERS.has(key)))
  } else {
    kept = new URLSearchParams()
  }

  // Nothing to take off: the path, written another way, is `private-paths.ts`'s to redirect
  if (target === path && kept.toString() === query.toString()) return

  setResponseHeaders(event, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })

  const rest = kept.toString()

  return sendRedirect(event, `${escapePath(target)}${rest ? `?${rest}` : ''}`, 303)
})
