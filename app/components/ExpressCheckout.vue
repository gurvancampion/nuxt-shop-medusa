<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'
import type { StripeElements, StripeExpressCheckoutElement } from '@stripe/stripe-js'
import type { Cart } from '#shared/cart'

import { cartFailure } from '#shared/cart'

import { markets } from '#markets'

/**
 * The wallet buttons, Apple Pay, Google Pay, Link and the others Stripe's Express Checkout Element shows, in the product
 * page's buy panel and at the start of checkout. This component only renders them: what a press does to a cart is
 * `useExpressCheckout`'s, with the cart `placement` names, see `app/utils/express-checkout.ts`.
 *
 * Rendered in the browser only, once the page has hydrated, and only with a Stripe publishable key, see
 * `useStripeSettings`. It loads Stripe.js only when the cart's region has Medusa's Stripe provider and there is
 * something to pay, then mounts the element hidden: the area shows once Stripe reports a wallet this browser has, and
 * stays collapsed otherwise, like without any wallet, with Stripe's script blocked, or when it fails to load. Nothing
 * of it is in the server's HTML, so a cached product page stays the same for everyone.
 *
 * On the product page, while this browser holds a wallet payment's cart paid without an order, see `usePaidCarts`, the
 * area says so instead, with a link to that cart's return route, and no button opens a sheet: a shopper who doesn't
 * know the last payment went through would pay a second time. Once its order is opened, by the shopper or found placed
 * by Stripe's webhook, or once the shopper starts a new order, the buttons come back. The cart is read once on the
 * page, only for a browser that holds such a record
 */
const props = defineProps<{
  /** The product page's buy panel, or checkout's first step */
  placement: 'product' | 'checkout'
  /**
   * On the product page, what a press buys: the chosen variant and quantity, its title and what it costs in the market,
   * `price × quantity`. Nothing while the choice can't be bought, like a sold-out variant: the buttons hide then
   */
  choice?: { variantId: string, quantity: number, title: string, total: number, currency: string } | null
  /** On checkout, the order is being placed another way: the buttons hide meanwhile */
  disabled?: boolean
}>()

const emit = defineEmits<{
  /** A sheet is open, or its payment on its way: checkout's steps wait meanwhile */
  busy: [busy: boolean]
}>()

const { t } = useI18n()
const settings = useStripeSettings()
const medusa = useMedusa()
const market = useMarket()
const cart = useCart()
const { language } = useLocalization()

const itemLabel = (item: HttpTypes.StoreCartLineItem) => t('expressCheckout.line', {
  title: [item.product_title, item.variant_title].filter(Boolean).join(', '),
  quantity: item.quantity
})

const source = props.placement === 'product'
  ? useProductWalletCart(() => props.choice ?? undefined)
  : useVisitorWalletCart(() => ({ item: itemLabel, shipping: t('expressCheckout.shipping'), credit: t('expressCheckout.credit') }))

/** The region of the cart a press pays: the market's on the product page, the visitor's cart's on checkout */
const regionId = computed(() => props.placement === 'product' ? market.value.regionId : cart.cart.value?.region_id)

const countries = computed(() => [...new Set(markets.filter(item => item.regionId && item.regionId === regionId.value).map(item => item.countryCode))])

const wallet = useExpressCheckout(source, { countries: () => countries.value })

const busy = computed(() => wallet.state.value !== 'idle')

watch(busy, value => emit('busy', value))

/** Stripe's frames outside the button, like its sheet's, which keep the focus for a while after the sheet closed */
const onStripeFrame = (active: Element) =>
  active instanceof HTMLIFrameElement && !container.value?.contains(active) && /\.stripe\.(com|network)\//.test(active.src)

let returning: ReturnType<typeof setInterval> | undefined

const stopReturning = () => {
  clearInterval(returning)
  returning = undefined
}

// The sheet closed without an order, like after a cancel: the focus goes back to the button that opened it, as with
// any dialog. Stripe takes its sheet down in its own time, its hidden frame holding the focus for a second or more, so
// this waits for the focus to leave Stripe's frames, up to a few seconds, then puts it on the button. Unless the
// shopper put it somewhere else meanwhile, like with a click or Tab: that wins
watch(() => wallet.state.value, (state, before) => {
  stopReturning()

  if (state !== 'idle' || !before || before === 'idle') return

  const started = Date.now()

  returning = setInterval(() => {
    const button = container.value?.querySelector('iframe')
    const active = document.activeElement

    if (!button || active === button) return stopReturning()

    const leftBehind = !active || active === document.body

    if (!leftBehind && active && !onStripeFrame(active)) return stopReturning()

    if (leftBehind || Date.now() - started > 3000) {
      button.focus()
      stopReturning()
    }
  }, 100)
})

const paidCarts = usePaidCarts()
const localePath = useLocalePath()

/** On the product page, a wallet payment's cart paid without an order, see `usePaidCarts().walletCart` */
const waiting = computed(() => props.placement === 'product' ? paidCarts.walletCart.value : undefined)
/** Medusa refunded its payment, see `isRefunded` */
const waitingRefunded = ref(false)

/**
 * Its order was placed meanwhile, like by Stripe's webhook: the record goes. Medusa has no such cart, a 404: the notice
 * goes, the record stays, dismissed, so its return route still never offers to pay it. Otherwise whether it was
 * refunded. A read that fails another way, like offline or a 5xx, keeps the notice
 */
const checkWaiting = async (cartId: string) => {
  const { cart: read, missing } = await medusa.store.cart.retrieve(cartId, { fields: 'id,completed_at,payment_collection.*' })
    .then(({ cart }) => ({ cart, missing: false }), (error: unknown) => ({ cart: undefined, missing: cartFailure(error) === 'missing' }))

  if (waiting.value !== cartId) return
  if (read?.completed_at) return paidCarts.release(cartId)
  if (missing) return paidCarts.dismiss(cartId)

  waitingRefunded.value = isRefunded(read as Cart | undefined)
}

/** Something to pay now: the buttons hide otherwise, but a sheet already open stays */
const payable = computed(() => !!source.preview() && source.payable() && !props.disabled && !waiting.value)

/** Stripe reported a wallet this browser can pay with */
const available = ref(false)

const container = useTemplateRef<HTMLElement>('container')

let elements: StripeElements | undefined
let element: StripeExpressCheckoutElement | undefined
/** `mount` is on its way: a second call does nothing */
let mounting = false
let destroyed = false

const destroy = () => {
  try {
    element?.destroy()
  } catch {
    // Stripe already destroyed it, after a load error
  }

  element = undefined
  elements = undefined
  available.value = false
}

const enabledRegions = new Map<string, Promise<boolean>>()

/** Whether Medusa's Stripe provider is enabled in the region: without it, no wallet payment can be made */
const stripeEnabled = (region: string) => {
  let enabled = enabledRegions.get(region)

  if (!enabled) {
    enabled = listPaymentProviderIds(medusa, region).then(ids => ids.includes(WALLET_PROVIDER), () => false)
    enabledRegions.set(region, enabled)
  }

  return enabled
}

const mount = async () => {
  const region = regionId.value
  const preview = source.preview()

  if (element || mounting || waiting.value || !region || !preview || !settings.publishableKey) return

  let start: { amount: number, currency: string }

  try {
    start = { amount: toStripeAmount(preview.total, preview.currency), currency: preview.currency }
  } catch {
    return
  }

  mounting = true

  const stripe = await stripeEnabled(region)
    .then(enabled => enabled ? loadStripeClient(settings.publishableKey) : undefined)
    .catch(() => undefined)
    .finally(() => {
      mounting = false
    })

  if (!stripe || destroyed || !container.value || element) return

  elements = stripe.elements({
    mode: 'payment',
    amount: start.amount,
    currency: start.currency,
    // The capture method of Medusa's Stripe provider, which the payment intent created at confirm has, see
    // `StripeCaptureMethod`. No setup for future use, like the provider's
    captureMethod: settings.captureMethod,
    locale: stripeLocale(language.value)
  })

  const created = elements.create('expressCheckout', {
    emailRequired: true,
    phoneNumberRequired: true,
    shippingAddressRequired: true,
    // Asked for explicitly: Stripe stops asking for it once the email, phone or shipping address is
    billingAddressRequired: true,
    allowedShippingCountries: countries.value.map(code => code.toUpperCase()),
    buttonHeight: 44,
    layout: { maxColumns: props.placement === 'product' ? 2 : 3, maxRows: 1, overflow: 'auto' }
  })

  element = created

  // Also for an element in a hidden container, and on its first render: the area shows once a wallet is there
  created.on('availablepaymentmethodschange', (event) => {
    available.value = Object.values(event.paymentMethods ?? {}).some(method => method?.available)
  })
  created.on('loaderror', () => {
    if (element === created) destroy()
  })

  wallet.attach(stripe, elements, created, start)
  created.mount(container.value)
}

const idle = useWhenIdle()

onMounted(() => {
  // A cart this browser saw paid is never offered a payment again, see `usePaidCarts`
  paidCarts.load()

  watch(waiting, (cartId) => {
    waitingRefunded.value = false

    if (cartId) checkWaiting(cartId)
  }, { immediate: true })

  // Once the page is idle, and again once there's something to pay and a region, like another variant chosen, or the
  // last wallet payment's order placed
  watch([idle, payable, regionId], ([ready]) => {
    if (ready) mount()
  }, { immediate: true })

  // What a press would pay changed, like another quantity or the cart's total: the element follows while no sheet is
  // open
  watch(() => {
    const preview = source.preview()

    return preview ? `${preview.total} ${preview.currency}` : ''
  }, () => {
    if (element) wallet.sync()
  })
})

onBeforeUnmount(() => {
  destroyed = true
  stopReturning()
  destroy()
})

const shown = computed(() => available.value && (payable.value || busy.value))

const status = computed(() => {
  switch (wallet.state.value) {
    case 'open':
    case 'paying':
      return t('expressCheckout.status.open')
    case 'placing':
    case 'leaving':
      return t('expressCheckout.status.placing')
    case 'closing':
      return t('expressCheckout.status.closing')
    default:
      return ''
  }
})
</script>

<template>
  <UAlert
    v-if="waiting"
    color="warning"
    variant="subtle"
    icon="i-lucide-circle-alert"
    :title="$t(waitingRefunded ? 'expressCheckout.paid.refundedTitle' : 'expressCheckout.paid.title')"
    :description="$t(waitingRefunded ? 'expressCheckout.paid.refunded' : 'expressCheckout.paid.description')"
    :actions="[
      { label: $t('expressCheckout.paid.status'), color: 'neutral', variant: 'outline', to: localePath({ path: '/checkout/return', query: { cart_id: waiting } }) },
      { label: $t('expressCheckout.paid.newOrder'), color: 'neutral', variant: 'link', onClick: () => paidCarts.dismiss(waiting!) }
    ]"
    class="mb-3"
  />

  <section
    v-show="shown && !waiting"
    :aria-labelledby="placement === 'checkout' ? 'express-checkout-title' : undefined"
    :aria-label="placement === 'product' ? $t('expressCheckout.title') : undefined"
    :class="placement === 'checkout' ? 'mb-10 flex flex-col gap-4' : 'mb-3'"
  >
    <h2
      v-if="placement === 'checkout'"
      id="express-checkout-title"
      class="text-center text-sm text-muted"
    >
      {{ $t('expressCheckout.title') }}
    </h2>

    <div ref="container" />

    <!-- What the sheet is doing, said to screen readers, and shown on checkout, whose steps wait meanwhile -->
    <p
      role="status"
      :class="placement === 'checkout' && status ? 'flex items-center justify-center gap-2 text-sm text-toned' : 'sr-only'"
    >
      <UIcon
        v-if="placement === 'checkout' && status && wallet.state.value !== 'open'"
        name="i-lucide-loader-circle"
        class="size-4 shrink-0 animate-spin"
      />
      {{ status }}
    </p>

    <USeparator
      v-if="placement === 'checkout'"
      :label="$t('expressCheckout.or')"
      :ui="{ label: 'text-muted' }"
    />
  </section>
</template>
