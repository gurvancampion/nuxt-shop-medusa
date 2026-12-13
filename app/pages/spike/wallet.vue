<script setup lang="ts">
/* eslint-disable @typescript-eslint/no-explicit-any, @stylistic/max-statements-per-line -- spike #23, not for merge */
// Spike #23, not for merge: a bare page with the Express Checkout Element in
// deferred mode, backed by a Medusa cart. Query switches for the experiments:
//   region=usd|eur|gbp         region of the cart (default usd)
//   capture=automatic|manual|automatic_async|none   Elements `captureMethod`
//   session=<json>             `data` sent with the Stripe payment session
//   noupdate=1                 never call elements.update (stale amount)
//   nolines=1                  resolve address and rate changes without line items
//   sort=0                     keep Medusa's order of shipping options (default: cheapest first)
//   promo=<code>               promotion code put on the cart when it is created
//   drift=1                    add one more of the item at confirm (a concurrent cart edit)
//   noguard=1                  no amount guard at confirm, to record what Stripe does with a mismatch
//   billing=1                  billingAddressRequired: true on the element
//   hidden=1                   mount the element in a hidden area, shown once a wallet is reported
//   slowclick=<ms>             resolve the click after this delay
//   nolink=1                   hide Link, the only wallet on localhost
//   wallets=always             ask for Apple Pay and Google Pay even where Stripe would hide them
import { loadStripe } from '@stripe/stripe-js'
import type { Stripe, StripeElements, StripeElementsOptionsMode } from '@stripe/stripe-js'

definePageMeta({ layout: false })

const config = useRuntimeConfig().public
const route = useRoute()
const lines = ref<string[]>([])
const walletVisible = ref(useRoute().query.hidden !== '1')
const state = reactive({ amount: 0, order: '' as string })

const t0 = import.meta.client ? performance.now() : 0
const log: Log = (step, detail) => {
  const line = `[${String(Math.round(performance.now() - t0)).padStart(6)} ms] ${step}${detail === undefined ? '' : ' ' + JSON.stringify(detail)}`
  lines.value.push(line)
  ;(window as any).__spikeLog.push({ t: Math.round(performance.now() - t0), step, detail })
  console.log('[spike]', line)
}

onMounted(async () => {
  ;(window as any).__spikeLog = []
  const q = route.query
  const currency = String(q.region ?? 'usd')
  const backendUrl = config.medusa.backendUrl
  const headers = { 'x-publishable-api-key': config.medusa.publishableKey }

  const { regions } = await (await fetch(`${backendUrl}/store/regions?fields=id,currency_code,countries.iso_2`, { headers })).json()
  const region = regions.find((r: any) => r.currency_code === currency)
  const { products } = await (await fetch(`${backendUrl}/store/products?handle=oxford-shirt&region_id=${region.id}&fields=title,variants.id,variants.title,variants.calculated_price.calculated_amount`, { headers })).json()
  const product = products[0]
  const variant = product.variants[0]
  const unitPrice = variant.calculated_price.calculated_amount
  log('product', { title: product.title, variant: variant.title, unitPrice, currency, region: region.id })

  const stripe = await loadStripe(config.stripe.publishableKey) as Stripe
  const captureMethod = q.capture === 'none' ? undefined : String(q.capture ?? 'automatic') as 'automatic'
  const options: StripeElementsOptionsMode = {
    mode: 'payment',
    amount: Math.round(unitPrice * 100),
    currency,
    ...(captureMethod ? { captureMethod } : {})
  }
  log('stripe.elements (deferred, no client secret)', options)
  const elements: StripeElements = stripe.elements(options)
  state.amount = options.amount!

  const flow = createWalletFlow({
    backendUrl,
    publishableKey: config.medusa.publishableKey,
    regionId: region.id,
    variantId: variant.id,
    quantity: 1,
    productTitle: product.title,
    unitPrice,
    currency,
    stripe,
    elements: () => elements,
    log,
    sessionData: q.session ? JSON.parse(String(q.session)) : undefined,
    sortRatesByPrice: q.sort !== '0',
    promoCodes: q.promo ? [String(q.promo)] : undefined,
    driftAtConfirm: q.drift === '1',
    noGuard: q.noguard === '1',
    skipAmountUpdate: q.noupdate === '1',
    omitLineItems: q.nolines === '1',
    returnUrl: id => `${location.origin}/spike/wallet-return?cart_id=${id}`
  })

  const ece = elements.create('expressCheckout', {
    emailRequired: true,
    phoneNumberRequired: true,
    shippingAddressRequired: true,
    allowedShippingCountries: region.countries.map((c: any) => c.iso_2.toUpperCase()),
    ...(q.billing === '1' ? { billingAddressRequired: true } : {}),
    ...(q.wallets === 'always' ? { paymentMethods: { applePay: 'always', googlePay: 'always' } } : {}),
    // nolink=1: no wallet at all on localhost, to see the area collapse
    ...(q.nolink === '1' ? { paymentMethods: { link: 'never' } } : {})
  } as any)
  ece.on('ready', (e) => {
    log('ece ready', { availablePaymentMethods: e.availablePaymentMethods, containerVisible: walletVisible.value })
    // No wallet: the area collapses
    if (q.hidden !== '1' && !e.availablePaymentMethods) walletVisible.value = false
  })
  // Stripe's current way to learn the available wallets; hidden=1 shows the area from it
  ece.on('availablepaymentmethodschange', (e) => {
    const available = Object.entries(e.paymentMethods ?? {}).filter(([, m]) => m?.available).map(([k]) => k)
    log('ece availablepaymentmethodschange', { paymentMethods: e.paymentMethods, available, containerVisible: walletVisible.value })
    if (q.hidden === '1') walletVisible.value = available.length > 0
  })
  ece.on('loaderror', e => log('ece loaderror', e.error))
  // slowclick=<ms> delays the resolve, to see what Stripe does past its one-second limit
  ece.on('click', e => q.slowclick ? setTimeout(() => { try { flow.onClick(e) } catch (err) { log('late click resolve threw', String(err)) } }, Number(q.slowclick)) : flow.onClick(e))
  ece.on('shippingaddresschange', e => flow.onShippingAddressChange(e))
  ece.on('shippingratechange', e => flow.onShippingRateChange(e))
  ece.on('confirm', async (e) => {
    const r = await flow.onConfirm(e)
    if (r.ok) state.order = r.order.id
  })
  ece.on('cancel', () => flow.onCancel())
  ece.mount('#wallet')

  // Handles for debugging from the console
  ;(window as any).__spike = { stripe, elements, ece, flow, region, variant }
})
</script>

<template>
  <main style="font-family: monospace; padding: 1rem; max-width: 1100px">
    <h1>Spike #23: wallet payment against a Medusa cart</h1>
    <p>Elements amount at start: {{ state.amount }} (minor units). Order: <b data-testid="order">{{ state.order || '-' }}</b></p>
    <div
      v-show="walletVisible"
      id="wallet"
      style="min-height: 1px; max-width: 400px"
    />
    <p
      v-if="!walletVisible"
      data-testid="no-wallet"
    >
      No wallet available: area collapsed.
    </p>
    <pre
      data-testid="log"
      style="white-space: pre-wrap; font-size: 11px"
    >{{ lines.join('\n') }}</pre>
  </main>
</template>
