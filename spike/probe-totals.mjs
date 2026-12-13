/* eslint-disable */ // Spike #23 tooling, not for merge
// Spike #23: which sums of Store API fields equal `cart.total`, on a cart with
// tax (8.25 % US rate) and a 10 % order promotion (spike/setup-tax-promo.sh).
//
//   node --env-file=api/.demo/storefront.env spike/probe-totals.mjs

const URL_ = process.env.MEDUSA_BACKEND_URL
const KEY = process.env.MEDUSA_PUBLISHABLE_KEY
async function store(method, path, body) {
  const res = await fetch(URL_ + path, { method, headers: { 'x-publishable-api-key': KEY, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(`${res.status} ${path}: ${JSON.stringify(json)}`)
  return json
}
const FIELDS = 'total,subtotal,tax_total,discount_total,discount_subtotal,discount_tax_total,item_total,item_subtotal,item_tax_total,shipping_total,shipping_subtotal,shipping_tax_total,shipping_discount_total,credit_line_total,currency_code,items.quantity,items.unit_price,items.subtotal,items.total,items.tax_total,items.discount_total,items.discount_subtotal,shipping_methods.name,shipping_methods.amount,shipping_methods.subtotal,shipping_methods.total,shipping_methods.tax_total,shipping_methods.discount_total,promotions.code'
const minor = x => Math.round(x * 100)
const sum = a => a.reduce((s, x) => s + x, 0)

const { regions } = await store('GET', '/store/regions')
const us = regions.find(r => r.currency_code === 'usd')
const { products } = await store('GET', `/store/products?limit=3&region_id=${us.id}&fields=title,variants.id`)

async function run(label, items, promo) {
  let { cart } = await store('POST', '/store/carts', { region_id: us.id, items, ...(promo ? { promo_codes: [promo] } : {}) })
  await store('POST', `/store/carts/${cart.id}`, { shipping_address: { country_code: 'us', province: 'CA', city: 'San Francisco', postal_code: '94107' } })
  const { shipping_options } = await store('GET', `/store/shipping-options?cart_id=${cart.id}`)
  ;({ cart } = await store('POST', `/store/carts/${cart.id}/shipping-methods?fields=${FIELDS}`, { option_id: shipping_options[0].id }))
  const c = cart
  const pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('raw_') && k !== 'id'))
  console.log(`\n## ${label}`)
  console.log('cart', JSON.stringify(pick({ ...c, items: undefined, shipping_methods: undefined, promotions: c.promotions?.map(p => p.code) })))
  console.log('items', JSON.stringify(c.items.map(pick)))
  console.log('shipping_methods', JSON.stringify(c.shipping_methods.map(pick)))
  const checks = {
    'item_total + shipping_total - credit_line_total': c.item_total + c.shipping_total - c.credit_line_total,
    'sum(items.total) + sum(shipping_methods.total) - credit_line_total': sum(c.items.map(i => i.total)) + sum(c.shipping_methods.map(s => s.total)) - c.credit_line_total,
    'subtotal + tax_total - discount_subtotal - credit_line_total': c.subtotal + c.tax_total - c.discount_subtotal - c.credit_line_total,
    'spike v1: sum(items.subtotal) + shipping_total + tax_total - discount_total': sum(c.items.map(i => i.subtotal)) + c.shipping_total + c.tax_total - c.discount_total
  }
  console.log(`cart.total = ${c.total} (${minor(c.total)} minor)`)
  // JavaScript floats: equal when they agree to 1e-9 (the API returns plain numbers)
  for (const [k, v] of Object.entries(checks)) console.log(`${Math.abs(v - c.total) < 1e-9 ? 'EQUAL ' : 'DIFFERS'} ${k} = ${v}`)
  // Minor units: lines rounded one by one, against the rounded total
  const lines = [...c.items.map(i => minor(i.total)), ...c.shipping_methods.map(s => minor(s.total)), -minor(c.credit_line_total)]
  console.log(`minor units: per-line sum ${sum(lines)} vs total ${minor(c.total)} -> ${sum(lines) === minor(c.total) ? 'line items can be sent' : 'MISMATCH: omit line items'}`)
}

const v = products.map(p => p.variants[0].id)
await run('one item, no promotion', [{ variant_id: v[0], quantity: 1 }])
await run('one item, SPIKE10', [{ variant_id: v[0], quantity: 1 }], 'SPIKE10')
await run('three lines, SPIKE10', [{ variant_id: v[0], quantity: 1 }, { variant_id: v[1], quantity: 3 }, { variant_id: v[2], quantity: 1 }], 'SPIKE10')
