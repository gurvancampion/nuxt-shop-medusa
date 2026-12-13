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

const fmt = r => `${r.status} ${JSON.stringify(r.json?.type === 'order' ? { type: 'order', order: r.json.order.id } : r.json?.type === 'cart' ? { type: 'cart', error: r.json.error } : r.json)}`
const sessionsOf = async id => (await store('GET', `/store/carts/${id}?fields=payment_collection.payment_sessions.status,completed_at`)).json.cart

// `prepare`: one cart with a pending Stripe session, printed for a manual completion
if (process.argv[2] === 'prepare') {
  const { cart } = await cartWithSession()
  console.log(cart.id)
  process.exit(0)
}

const cases = [
  ['not confirmed (requires_payment_method)', null],
  ['declined card (pm_card_chargeDeclined)', 'pm_card_chargeDeclined'],
  ['3DS required (pm_card_authenticationRequired)', 'pm_card_authenticationRequired'],
  ['canceled on Stripe', 'cancel'],
  ['succeeded (pm_card_visa), then two completes in parallel', 'pm_card_visa']
]
for (const [label, pm] of cases) {
  const { cart, pi } = await cartWithSession()
  let status = 'requires_payment_method'
  if (pm === 'cancel') {
    status = (await stripe(`/payment_intents/${pi}/cancel`, {})).status
  } else if (pm) {
    const r = await stripe(`/payment_intents/${pi}/confirm`, { payment_method: pm, return_url: 'http://localhost:3023/spike/wallet-return' })
    status = r.status ?? `error: ${r.error?.code} (${r.error?.payment_intent?.status})`
  }
  console.log(`\n## ${label}\nStripe intent: ${status}`)
  if (pm === 'pm_card_visa') {
    const t = Date.now()
    const both = await Promise.all([0, 1].map(async () => { const r = await store('POST', `/store/carts/${cart.id}/complete`); return `${fmt(r)} after ${Date.now() - t} ms` }))
    both.forEach((r, i) => console.log(`complete #${i + 1} (parallel) -> ${r}`))
  } else {
    console.log(`complete -> ${fmt(await store('POST', `/store/carts/${cart.id}/complete`))}`)
  }
  const after = await sessionsOf(cart.id)
  console.log(`cart after: completed_at=${after.completed_at} sessions=${JSON.stringify(after.payment_collection?.payment_sessions?.map(s => s.status))}`)
  const again = await store('POST', `/store/carts/${cart.id}/complete`)
  const after2 = await sessionsOf(cart.id)
  console.log(`complete again -> ${fmt(again)}; sessions=${JSON.stringify(after2.payment_collection?.payment_sessions?.map(s => s.status))}`)
}
