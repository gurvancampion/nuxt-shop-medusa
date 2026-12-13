/* eslint-disable @typescript-eslint/no-explicit-any, @stylistic/max-statements-per-line -- spike #23, not for merge */
// Spike #23, not for merge: the mapping from Express Checkout Element events to
// Medusa cart operations, kept apart from the page that renders the button, as
// the spec's "One module" asks. Plain `fetch` on the Store API.
import type {
  StripeElements,
  Stripe,
  StripeExpressCheckoutElementClickEvent,
  StripeExpressCheckoutElementShippingAddressChangeEvent,
  StripeExpressCheckoutElementShippingRateChangeEvent,
  StripeExpressCheckoutElementConfirmEvent
} from '@stripe/stripe-js'

type Json = Record<string, any>
export type Log = (step: string, detail?: unknown) => void

export interface WalletFlowOptions {
  backendUrl: string
  publishableKey: string
  regionId: string
  variantId: string
  quantity: number
  productTitle: string
  unitPrice: number // major units
  currency: string
  stripe: Stripe
  elements: () => StripeElements
  log: Log
  // Extra `data` for the Stripe payment session, to test intent options from the storefront
  sessionData?: Json
  // Promotion codes put on the cart when it is created
  promoCodes?: string[]
  // Order shipping options by price before offering them (the wallet preselects the first)
  sortRatesByPrice?: boolean
  // Skip elements.update, to see what the sheet shows and what is charged when the amount is stale
  skipAmountUpdate?: boolean
  // Resolve address and rate changes without line items
  omitLineItems?: boolean
  // Turn off the amount guard at confirm, to record what Stripe does with a mismatch
  noGuard?: boolean
  // Simulate a concurrent cart edit: add one to the item's quantity at confirm, before the address is written
  driftAtConfirm?: boolean
  returnUrl: (cartId: string) => string
}

// Medusa amounts are in major units, Stripe's in minor units. Two-decimal currencies only here:
// the real helper must match the provider's getSmallestUnit (zero- and three-decimal currencies, ISK and UGX).
export const toMinor = (amount: number) => Math.round(amount * 100)

const CART_FIELDS = 'id,email,total,subtotal,item_total,shipping_total,tax_total,discount_total,discount_subtotal,credit_line_total,currency_code,*items,items.total,shipping_address.*,billing_address.*,shipping_methods.shipping_option_id,shipping_methods.amount,shipping_methods.name,shipping_methods.total,promotions.code,payment_collection.id,payment_collection.amount,payment_collection.payment_sessions.id,payment_collection.payment_sessions.status'

export class MedusaError extends Error {
  constructor(public status: number, public body: Json | null, path: string) {
    super(`${status} on ${path}: ${body?.message ?? JSON.stringify(body)}`)
  }
}

export function createWalletFlow(o: WalletFlowOptions) {
  const startAmount = toMinor(o.unitPrice * o.quantity)
  let cartPromise: Promise<Json> | null = null
  let shippingOptions: Json[] = []
  // The amount and currency last applied to Elements without error: what the sheet shows
  let applied = { amount: startAmount, currency: o.currency }
  // A confirm in progress, or a paid cart: a `cancel` must not drop it
  let confirming = false
  let paid = false

  async function store(method: string, path: string, body?: Json) {
    const t = performance.now()
    const res = await fetch(o.backendUrl + path, {
      method,
      headers: { 'x-publishable-api-key': o.publishableKey, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    })
    const json = await res.json().catch(() => null)
    o.log(`medusa ${method} ${path.split('?')[0]} -> ${res.status} (${Math.round(performance.now() - t)} ms)`, body)
    if (!res.ok) throw new MedusaError(res.status, json, path)
    return json
  }

  // cart.total = item_total + shipping_total - credit_line_total, and each item's and shipping method's
  // `total` already includes its tax and its discount. Lines are rounded one by one, so their sum can
  // miss the rounded total by a cent: then no line items are sent.
  function lineItems(cart: Json) {
    const lines = [
      ...cart.items.map((i: Json) => ({ name: `${i.product_title} (${i.variant_title}) x ${i.quantity}`, amount: toMinor(i.total) })),
      ...(cart.shipping_methods ?? []).map((s: Json) => ({ name: `Shipping: ${s.name}`, amount: toMinor(s.total) })),
      ...(cart.credit_line_total ? [{ name: 'Credit', amount: -toMinor(cart.credit_line_total) }] : [])
    ]
    const sum = lines.reduce((s, l) => s + l.amount, 0)
    if (sum !== toMinor(cart.total)) {
      o.log(`line items omitted: they add up to ${sum}, the total is ${toMinor(cart.total)}`)
      return undefined
    }
    return lines
  }

  const rates = () => shippingOptions.map(s => ({ id: s.id, displayName: s.name, amount: toMinor(s.amount) }))

  // Applies the cart total to Elements; false when Elements refused it (the event must then be rejected)
  async function setAmount(cart: Json) {
    const amount = toMinor(cart.total)
    if (o.skipAmountUpdate) { o.log(`elements.update SKIPPED (cart total ${amount})`); return true }
    const { error } = await o.elements().update({ amount }) as any ?? {}
    o.log(`elements.update amount=${amount}`, error ? { error } : undefined)
    if (error) return false
    applied = { amount, currency: cart.currency_code }
    return true
  }

  async function setShippingMethod(cartId: string, optionId: string) {
    return (await store('POST', `/store/carts/${cartId}/shipping-methods?fields=${CART_FIELDS}`, { option_id: optionId })).cart
  }

  const currentCart = async () => {
    if (!cartPromise) throw new Error('No cart: the click handler did not run')
    return await cartPromise
  }

  const payload = (cart: Json, withRates: boolean) => {
    const items = o.omitLineItems ? undefined : lineItems(cart)
    return { ...(withRates ? { shippingRates: rates() } : {}), ...(items ? { lineItems: items } : {}) }
  }

  return {
    startAmount,
    get cartPromise() { return cartPromise },

    // Press: no network work before resolve, the cart is created after it
    onClick(event: StripeExpressCheckoutElementClickEvent) {
      const t = performance.now()
      event.resolve({
        lineItems: [{ name: `${o.productTitle} x ${o.quantity}`, amount: startAmount }]
      })
      const resolvedIn = performance.now() - t
      paid = false
      cartPromise = store('POST', `/store/carts?fields=${CART_FIELDS}`, {
        region_id: o.regionId,
        items: [{ variant_id: o.variantId, quantity: o.quantity }],
        ...(o.promoCodes?.length ? { promo_codes: o.promoCodes } : {})
      }).then(r => r.cart)
      cartPromise.catch(e => o.log('cart creation failed', String(e)))
      o.log(`click resolved in ${resolvedIn.toFixed(1)} ms, cart creation started`, { expressPaymentType: event.expressPaymentType })
    },

    async onShippingAddressChange(event: StripeExpressCheckoutElementShippingAddressChangeEvent) {
      const t = performance.now()
      o.log('shippingaddresschange', { name: event.name, address: event.address })
      try {
        const { id } = await currentCart()
        o.log(`cart ready after ${Math.round(performance.now() - t)} ms in the address handler`)
        const a = event.address
        await store('POST', `/store/carts/${id}?fields=${CART_FIELDS}`, {
          shipping_address: {
            // Medusa only accepts lower-case country codes
            country_code: a.country.toLowerCase(),
            province: a.state || null,
            city: a.city || null,
            postal_code: a.postal_code || null
          }
        })
        shippingOptions = (await store('GET', `/store/shipping-options?cart_id=${id}`)).shipping_options
        for (const s of shippingOptions.filter(s => s.price_type === 'calculated')) {
          s.amount = (await store('POST', `/store/shipping-options/${s.id}/calculate`, { cart_id: id })).shipping_option.amount
        }
        // An option without a price or without stock cannot be offered
        shippingOptions = shippingOptions.filter(s => typeof s.amount === 'number' && !s.insufficient_inventory)
        if (o.sortRatesByPrice) shippingOptions.sort((x, y) => x.amount - y.amount)
        if (!shippingOptions.length) {
          o.log('no shipping option: reject')
          return event.reject()
        }
        // The wallet preselects the first rate and sends no event for it
        const cart = await setShippingMethod(id, shippingOptions[0]!.id)
        if (!await setAmount(cart)) { o.log('shippingaddresschange: reject (elements.update failed)'); return event.reject() }
        const p = payload(cart, true)
        event.resolve(p)
        o.log(`shippingaddresschange resolved after ${Math.round(performance.now() - t)} ms`, p)
      } catch (e) {
        o.log('shippingaddresschange: reject', String(e))
        event.reject()
      }
    },

    async onShippingRateChange(event: StripeExpressCheckoutElementShippingRateChangeEvent) {
      const t = performance.now()
      o.log('shippingratechange', event.shippingRate)
      try {
        const { id } = await currentCart()
        const cart = await setShippingMethod(id, event.shippingRate.id)
        if (!await setAmount(cart)) { o.log('shippingratechange: reject (elements.update failed)'); return event.reject() }
        const p = payload(cart, false)
        event.resolve(p)
        o.log(`shippingratechange resolved after ${Math.round(performance.now() - t)} ms`, p)
      } catch (e) {
        o.log('shippingratechange: reject', String(e))
        event.reject()
      }
    },

    async onConfirm(event: Pick<StripeExpressCheckoutElementConfirmEvent, 'billingDetails' | 'shippingAddress' | 'shippingRate' | 'paymentFailed' | 'expressPaymentType'>) {
      const t = performance.now()
      confirming = true
      o.log('confirm', { expressPaymentType: event.expressPaymentType, billingDetails: event.billingDetails, shippingAddress: event.shippingAddress, shippingRate: event.shippingRate, applied })
      const fail = (step: string, e: unknown) => {
        o.log(`FAILED at ${step}`, e instanceof MedusaError ? e.body : e instanceof Error ? `${e.name}: ${e.message}` : e)
        confirming = false
        event.paymentFailed({ reason: 'fail' })
        return { ok: false as const, step, error: e }
      }

      const submitted = await o.elements().submit()
      o.log(`elements.submit after ${Math.round(performance.now() - t)} ms`, submitted.error ? { error: submitted.error } : undefined)
      if (submitted.error) return fail('submit', submitted.error)

      let cart: Json
      try {
        const { id } = await currentCart()
        if (o.driftAtConfirm) {
          // Another tab adds one more of the item between the last address event and confirm
          const c = (await store('GET', `/store/carts/${id}?fields=*items`)).cart
          await store('POST', `/store/carts/${id}/line-items/${c.items[0].id}`, { quantity: c.items[0].quantity + 1 })
        }
        const [first, ...rest] = (event.shippingAddress?.name ?? event.billingDetails?.name ?? '').split(' ')
        const ship = event.shippingAddress?.address
        const bill = event.billingDetails?.address
        const shipping_address = ship && {
          first_name: first, last_name: rest.join(' '),
          address_1: ship.line1, address_2: ship.line2 || null, city: ship.city,
          province: ship.state || null, postal_code: ship.postal_code, country_code: ship.country.toLowerCase(),
          phone: event.billingDetails?.phone || null
        }
        // Without billingAddressRequired, Link gives a billing postal code only:
        // fall back to the shipping address when the billing address has no country
        const billing_address = bill?.country
          ? {
              first_name: (event.billingDetails?.name ?? '').split(' ')[0], last_name: (event.billingDetails?.name ?? '').split(' ').slice(1).join(' '),
              address_1: bill.line1, address_2: bill.line2 || null, city: bill.city,
              province: bill.state || null, postal_code: bill.postal_code, country_code: bill.country.toLowerCase()
            }
          : shipping_address
        cart = (await store('POST', `/store/carts/${id}?fields=${CART_FIELDS}`, {
          email: event.billingDetails?.email,
          shipping_address,
          billing_address
        })).cart
        if (event.shippingRate && cart.shipping_methods?.[0]?.shipping_option_id !== event.shippingRate.id) {
          cart = await setShippingMethod(id, event.shippingRate.id)
        }
        o.log(`cart before the session: total=${cart.total} (${toMinor(cart.total)} minor)`, { shipping_methods: cart.shipping_methods, payment_collection: cart.payment_collection })
      } catch (e) { return fail('cart update', e) }

      // Guard 1: the cart must still be what the sheet showed, before any intent is created
      if (!o.noGuard && (toMinor(cart.total) !== applied.amount || cart.currency_code !== applied.currency)) {
        return fail('amount guard (cart)', { cart: { amount: toMinor(cart.total), currency: cart.currency_code }, sheet: applied })
      }

      let clientSecret: string
      try {
        const pc = (await store('POST', '/store/payment-collections', { cart_id: cart.id })).payment_collection
        const session = (await store('POST', `/store/payment-collections/${pc.id}/payment-sessions`, { provider_id: 'pp_stripe_stripe', data: o.sessionData })).payment_collection.payment_sessions[0]
        const pi = session.data
        clientSecret = pi.client_secret
        o.log('payment intent created by Medusa', {
          id: pi.id, amount: pi.amount, currency: pi.currency, capture_method: pi.capture_method,
          automatic_payment_methods: pi.automatic_payment_methods, payment_method_types: pi.payment_method_types,
          setup_future_usage: pi.setup_future_usage, payment_method_configuration_details: pi.payment_method_configuration_details
        })
        // Guard 2: the intent must be for what the sheet showed
        if (!o.noGuard && (pi.amount !== applied.amount || pi.currency !== applied.currency)) {
          return fail('amount guard (intent)', { intent: { amount: pi.amount, currency: pi.currency }, sheet: applied })
        }
      } catch (e) { return fail('payment session', e) }

      const confirmed = await o.stripe.confirmPayment({
        elements: o.elements(),
        clientSecret,
        confirmParams: { return_url: o.returnUrl(cart.id) },
        redirect: 'if_required'
      })
      let status = confirmed.paymentIntent?.status
      if (confirmed.error) {
        o.log('confirmPayment error', { type: confirmed.error.type, code: confirmed.error.code, message: confirmed.error.message })
        // Not exercised in the spike: a non-card error may hide a payment that went through
        if (confirmed.error.type !== 'card_error' && confirmed.error.type !== 'validation_error') {
          const r = await o.stripe.retrievePaymentIntent(clientSecret).catch(e => ({ error: e }))
          status = (r as any).paymentIntent?.status
          o.log(`retrievePaymentIntent after the error: ${status ?? 'failed'}`, (r as any).error && { error: String((r as any).error.message ?? (r as any).error) })
        }
        if (status !== 'succeeded' && status !== 'requires_capture') {
          if (status === 'processing') o.log('PENDING: processing, to be shown as pending, not failed')
          return fail('stripe.confirmPayment', { type: confirmed.error.type, code: confirmed.error.code, message: confirmed.error.message })
        }
      }
      o.log(`confirmPayment: ${status} after ${Math.round(performance.now() - t)} ms`, confirmed.paymentIntent && { capture_method: confirmed.paymentIntent.capture_method, amount: confirmed.paymentIntent.amount, payment_method_types: confirmed.paymentIntent.payment_method_types })
      paid = true

      try {
        const done = await store('POST', `/store/carts/${cart.id}/complete`)
        confirming = false
        if (done.type === 'order') {
          o.log(`ORDER ${done.order.display_id} ${done.order.id} total=${done.order.total} after ${Math.round(performance.now() - t)} ms`)
          return { ok: true as const, order: done.order }
        }
        return fail('complete (200, type cart)', done.error)
      } catch (e) { return fail('complete', e) }
    },

    async onCancel() {
      if (confirming || paid) return o.log(`cancel ignored (${confirming ? 'confirm in progress' : 'cart paid'})`)
      o.log('cancel: back to the starting amount, the cart is abandoned')
      cartPromise = null
      shippingOptions = []
      const { error } = await o.elements().update({ amount: startAmount }) as any ?? {}
      if (error) o.log('elements.update failed on cancel', error)
      else applied = { amount: startAmount, currency: o.currency }
    }
  }
}
