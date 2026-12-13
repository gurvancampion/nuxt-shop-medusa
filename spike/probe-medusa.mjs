/* eslint-disable */ // Spike #23 tooling, not for merge
// Spike #23: the Medusa half of the wallet flow, without a browser.
// Records every Store API call the wallet events would make, with timings.
//
//   node --env-file=api/.demo/storefront.env spike/probe-medusa.mjs
//
// Client secrets are redacted in the output.

const URL_ = process.env.MEDUSA_BACKEND_URL
const KEY = process.env.MEDUSA_PUBLISHABLE_KEY
const log = []

const redact = v => JSON.parse(JSON.stringify(v, (k, x) =>
  k === 'client_secret' && typeof x === 'string' ? x.replace(/_secret_.*/, '_secret_<redacted>') : x))

async function call(label, method, path, body) {
  const t = performance.now()
  const res = await fetch(URL_ + path, {
    method,
    headers: { 'x-publishable-api-key': KEY, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json().catch(() => null)
  const ms = Math.round(performance.now() - t)
  log.push({ label, request: `${method} ${path}`, body, status: res.status, ms })
  console.log(`\n## ${label}\n${method} ${path} -> ${res.status} in ${ms} ms`)
  if (body) console.log('body', JSON.stringify(body))
  return { status: res.status, json: redact(json), ms }
}

const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o?.[k]]))
const cartFields = '?fields=id,total,subtotal,shipping_total,tax_total,currency_code,shipping_address.*,shipping_methods.shipping_option_id,shipping_methods.amount,payment_collection.id,payment_collection.amount,payment_collection.payment_sessions.id,payment_collection.payment_sessions.status'
const showCart = c => console.log(JSON.stringify(pick(c, ['total', 'subtotal', 'shipping_total', 'tax_total', 'currency_code', 'shipping_address', 'shipping_methods', 'payment_collection'])))

const { json: { regions } } = await call('regions', 'GET', '/store/regions?fields=id,currency_code,countries.iso_2')
const us = regions.find(r => r.currency_code === 'usd')
const eu = regions.find(r => r.currency_code === 'eur')
const { json: { products } } = await call('product', 'GET', `/store/products?handle=oxford-shirt&region_id=${us.id}&fields=variants.id,variants.calculated_price.calculated_amount`)
const variant = products[0]?.variants[0] ?? (await call('any product', 'GET', `/store/products?limit=1&region_id=${us.id}&fields=variants.id`)).json.products[0].variants[0]

// Press: the cart is created in the background in one call
let r = await call('press: create cart with the item', 'POST', `/store/carts${cartFields}`, { region_id: us.id, items: [{ variant_id: variant.id, quantity: 1 }] })
const cart = r.json.cart
showCart(cart)

// Address change: the partial address a wallet gives (Apple Pay redacts street and name)
r = await call('address change: partial address, upper-case country as the wallet sends it', 'POST', `/store/carts/${cart.id}${cartFields}`, { shipping_address: { city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'US' } })
console.log(r.status, JSON.stringify(r.json?.cart?.shipping_address ?? r.json))
r = await call('address change: partial address, lower-case country', 'POST', `/store/carts${'/' + cart.id}${cartFields}`, { shipping_address: { city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us' } })
showCart(r.json.cart)
r = await call('address change: country outside the region', 'POST', `/store/carts/${cart.id}${cartFields}`, { shipping_address: { city: 'Paris', postal_code: '75001', country_code: 'fr' } })
console.log(JSON.stringify(r.json))
r = await call('address change: country only (Google Pay can give little more)', 'POST', `/store/carts/${cart.id}${cartFields}`, { shipping_address: { country_code: 'us', city: null, province: null, postal_code: null } })
console.log(JSON.stringify(r.json?.cart?.shipping_address ?? r.json))
await call('address change: back to the partial address', 'POST', `/store/carts/${cart.id}`, { shipping_address: { city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us' } })

r = await call('shipping options for the cart', 'GET', `/store/shipping-options?cart_id=${cart.id}`)
const options = r.json.shipping_options
console.log(JSON.stringify(options.map(o => pick(o, ['id', 'name', 'price_type', 'amount', 'calculated_price', 'insufficient_inventory']))))
for (const o of options.filter(o => o.price_type === 'calculated')) {
  const c = await call(`calculate ${o.name}`, 'POST', `/store/shipping-options/${o.id}/calculate`, { cart_id: cart.id })
  console.log(JSON.stringify(c.json))
}

r = await call('set the first option (the wallet preselects it without an event)', 'POST', `/store/carts/${cart.id}/shipping-methods${cartFields}`, { option_id: options[0].id })
showCart(r.json.cart)
r = await call('rate change: second option', 'POST', `/store/carts/${cart.id}/shipping-methods${cartFields}`, { option_id: options[1].id })
showCart(r.json.cart)
console.log('shipping methods after two calls:', r.json.cart.shipping_methods.length)

// Confirm: email, full address, billing, then the payment session
r = await call('confirm: email, full shipping and billing address', 'POST', `/store/carts/${cart.id}${cartFields}`, {
  email: 'wallet@example.com',
  shipping_address: { first_name: 'Jenny', last_name: 'Rosen', address_1: '1 Main St', city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us', phone: '+15555550100' },
  billing_address: { first_name: 'Jenny', last_name: 'Rosen', address_1: '1 Main St', city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us' }
})
showCart(r.json.cart)

r = await call('confirm: payment collection', 'POST', '/store/payment-collections', { cart_id: cart.id })
const pc = r.json.payment_collection
console.log(JSON.stringify(pc))
r = await call('confirm: Stripe payment session', 'POST', `/store/payment-collections/${pc.id}/payment-sessions`, { provider_id: 'pp_stripe_stripe' })
const session = r.json.payment_collection.payment_sessions[0]
console.log('session', JSON.stringify(pick(session, ['id', 'status', 'amount', 'currency_code', 'provider_id'])))
console.log('session.data keys', Object.keys(session.data).join(','))
console.log('payment intent', JSON.stringify(pick(session.data, ['id', 'object', 'amount', 'currency', 'capture_method', 'confirmation_method', 'automatic_payment_methods', 'payment_method_types', 'payment_method_configuration_details', 'setup_future_usage', 'status', 'client_secret', 'metadata', 'customer', 'description'])))

// What invalidates the session
r = await call('same-total update after the session (email again, billing again)', 'POST', `/store/carts/${cart.id}${cartFields}`, { email: 'wallet2@example.com', billing_address: { first_name: 'J', last_name: 'R', address_1: '2 Main St', city: 'San Francisco', province: 'CA', postal_code: '94107', country_code: 'us' } })
console.log('sessions after same-total update:', JSON.stringify(r.json.cart.payment_collection))
r = await call('re-adding the same shipping option after the session', 'POST', `/store/carts/${cart.id}/shipping-methods${cartFields}`, { option_id: options[1].id })
console.log('sessions after re-adding the same option:', JSON.stringify(r.json.cart.payment_collection))

// Complete before Stripe has confirmed anything
r = await call('complete before confirming on Stripe', 'POST', `/store/carts/${cart.id}/complete`)
console.log(JSON.stringify(r.json?.type ? { type: r.json.type, error: r.json.error } : r.json))

r = await call('total change after the session (shipping option back to the first)', 'POST', `/store/carts/${cart.id}/shipping-methods${cartFields}`, { option_id: options[0].id })
console.log('sessions after a total change:', JSON.stringify(r.json.cart.payment_collection))

// Europe: a region with several countries
r = await call('EU cart', 'POST', `/store/carts${cartFields}`, { region_id: eu.id, items: [{ variant_id: variant.id, quantity: 1 }] })
console.log('EU cart address after creation:', JSON.stringify(r.json.cart.shipping_address))
const eid = r.json.cart.id
r = await call('EU cart: partial German address', 'POST', `/store/carts/${eid}${cartFields}`, { shipping_address: { city: 'Berlin', postal_code: '10115', country_code: 'de' } })
r = await call('EU shipping options', 'GET', `/store/shipping-options?cart_id=${eid}`)
console.log(JSON.stringify(r.json.shipping_options.map(o => pick(o, ['id', 'name', 'price_type', 'amount']))))
