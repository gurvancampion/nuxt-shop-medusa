import { isCartId } from '#shared/cart'

// A payment that left the site, like a bank's page, comes back to checkout's return route with Stripe's parameters
// added to its URL, the payment intent's id and client secret among them, see `app/pages/checkout/return.vue`. The
// route doesn't use them: Medusa reads the payment from Stripe when it completes the cart. They're taken off before
// anything renders, with a redirect to the route with only the cart id, so the client secret is never in the page, its
// payload or the history entry it leaves. `no-store` and `no-referrer`, like every checkout URL
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  if (!/^\/(?:[a-z]{2,3}-[a-z]{2}\/)?checkout\/return\/?$/i.test(event.path.split('?')[0]!)) return

  const query = getQuery(event)
  const keys = Object.keys(query)

  if (keys.every(key => key === 'cart_id') && (!keys.length || isCartId(query.cart_id))) return

  const target = isCartId(query.cart_id) ? `?${new URLSearchParams({ cart_id: query.cart_id })}` : ''

  setResponseHeaders(event, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })

  return sendRedirect(event, `${event.path.split('?')[0]}${target}`, 303)
})
