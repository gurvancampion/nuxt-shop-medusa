/* eslint-disable */ // Spike #23 tooling, not for merge
// Spike #23: what POST /store/carts/:id/complete answers for each state of the
// Stripe payment intent. The intent is created by Medusa's provider, then
// confirmed server-side with Stripe's test payment methods.
//
//   node --env-file=api/.demo/storefront.env --env-file=api/.env spike/probe-complete.mjs
//
// Test mode only. Never prints a key or a client secret.

const URL_ = process.env.MEDUSA_BACKEND_URL
const KEY = process.env.MEDUSA_PUBLISHABLE_KEY
if (!process.env.STRIPE_API_KEY?.startsWith('sk_test_')) throw new Error('test mode secret key required')

async function store(method, path, body) {
  const res = await fetch(URL_ + path, { method, headers: { 'x-publishable-api-key': KEY, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  return { status: res.status, json: await res.json().catch(() => null) }
}
async function stripe(path, params) {
  const res = await fetch('https://api.stripe.com/v1' + path, {
    method: 'POST',
    headers: { 'authorization': `Bearer ${process.env.STRIPE_API_KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params)
  })
  return res.json()
}

const { json: { regions } } = await store('GET', '/store/regions')
const us = regions.find(r => r.currency_code === 'usd')
const { json: { products } } = await store('GET', `/store/products?handle=oxford-shirt&region_id=${us.id}&fields=variants.id`)

async function cartWithSession() {
  const cart = (await store('POST', '/store/carts', { region_id: us.id, email: 'probe@example.com', items: [{ variant_id: products[0].variants[0].id, quantity: 1 }] })).json.cart
  await store('POST', `/store/carts/${cart.id}`, { shipping_address: { first_name: 'A', last_name: 'B', address_1: '1 Main St', city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us' } })
  const { json: { shipping_options } } = await store('GET', `/store/shipping-options?cart_id=${cart.id}`)
  await store('POST', `/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options[0].id })
  const pc = (await store('POST', '/store/payment-collections', { cart_id: cart.id })).json.payment_collection
  const session = (await store('POST', `/store/payment-collections/${pc.id}/payment-sessions`, { provider_id: 'pp_stripe_stripe' })).json.payment_collection.payment_sessions[0]
  return { cart, pi: session.data.id }
}

const cases = [
  ['not confirmed (requires_payment_method)', null],
  ['declined card (pm_card_chargeDeclined)', 'pm_card_chargeDeclined'],
  ['3DS required (pm_card_authenticationRequired)', 'pm_card_authenticationRequired'],
  ['succeeded (pm_card_visa)', 'pm_card_visa']
]
for (const [label, pm] of cases) {
  const { cart, pi } = await cartWithSession()
  let status = 'requires_payment_method'
  if (pm) {
    const r = await stripe(`/payment_intents/${pi}/confirm`, { payment_method: pm, return_url: 'http://localhost:3023/spike/wallet-return' })
    status = r.status ?? `error: ${r.error?.code} (${r.error?.payment_intent?.status})`
  }
  const done = await store('POST', `/store/carts/${cart.id}/complete`)
  const sessions = (await store('GET', `/store/carts/${cart.id}?fields=payment_collection.payment_sessions.status,completed_at`)).json.cart
  console.log(`\n## ${label}\nStripe intent after confirm: ${status}\nPOST /store/carts/:id/complete -> ${done.status} ${JSON.stringify(done.json?.type === 'order' ? { type: 'order', order: done.json.order.id } : done.json?.type === 'cart' ? { type: 'cart', error: done.json.error } : done.json)}\ncart after: completed_at=${sessions.completed_at} sessions=${JSON.stringify(sessions.payment_collection?.payment_sessions?.map(s => s.status))}`)
  if (done.json?.type === 'order') {
    const again = await store('POST', `/store/carts/${cart.id}/complete`)
    console.log(`complete again -> ${again.status} ${again.json?.type ?? JSON.stringify(again.json)}`)
  }
}
