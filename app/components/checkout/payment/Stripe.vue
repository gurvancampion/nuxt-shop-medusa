<script setup lang="ts">
import type { PaymentIntent, Stripe, StripeElements, StripeError, StripePaymentElement } from '@stripe/stripe-js'
import type { CheckoutAuthorization, CheckoutPaymentEmits, CheckoutPaymentExposed, CheckoutPaymentProps } from '~/utils/checkout-payment'

/**
 * Medusa's Stripe provider, `pp_stripe_stripe`, with Stripe's Payment Element: a card, or another method the Stripe
 * account turns on for the currency. See `CHECKOUT_PAYMENT_PROVIDERS` for what a provider's component receives, emits
 * and exposes.
 *
 * The element is created from the session's client secret: the payment intent Medusa's provider created for the cart's
 * total, so the element takes its amount, currency and capture method from the intent. A new session, after a change
 * to the total, has a new intent: the element is created again for it.
 *
 * "Place order" confirms the payment with Stripe, which asks for the bank's authentication in its own window when the
 * card needs it, or leaves the site for a method that does, like a bank's page, and comes back to `/checkout/return`.
 * Only once Stripe says the payment went through is the cart completed. The billing details are the cart's billing
 * address, which checkout's first step collected, so the element doesn't ask for them again
 */
const props = defineProps<CheckoutPaymentProps>()

const emit = defineEmits<CheckoutPaymentEmits>()

const { t, locale } = useI18n()
const cartStore = useCart()
const { language } = useLocalization()
const localePath = useLocalePath()
const settings = useStripeSettings()

const container = useTemplateRef<HTMLElement>('container')
/**
 * - `loading`: Stripe.js, the session or the element is on its way
 * - `ready`: the element shows
 * - `received`: Stripe already has the session's payment, like after a tab closed between the payment and the order:
 *   placing the order completes the cart, without asking for a card again
 * - `action`: the payment waits for the bank's authentication, like after a reload in the middle of it: placing the
 *   order completes the cart, Medusa answers `requires_more`, and `resume` asks for the authentication again
 * - `error`: Stripe.js or the element couldn't load, with a way to try again
 */
const state = ref<'loading' | 'ready' | 'received' | 'action' | 'error'>('loading')

let stripe: Stripe | undefined
let elements: StripeElements | undefined
let element: StripePaymentElement | undefined
/** The client secret the element was created with */
let mounted: string | undefined
/** The client secrets whose payment Stripe confirmed: placing the order again only completes the cart */
const confirmed = new Set<string>()
/**
 * The form was created again for a new session, like after the total changed in another tab or with a sign-in: what
 * the shopper typed is gone, and the form says so until it's complete again
 */
const renewed = ref(false)

const clientSecret = computed(() => {
  const value = props.session?.data?.client_secret

  return typeof value === 'string' && value ? value : undefined
})

// The element follows the theme: colours of `app/assets/main.css`. It runs in Stripe's frame, which can't load the
// storefront's fonts, so it uses the system's
const appearance = {
  theme: 'stripe' as const,
  variables: {
    colorPrimary: '#0a0a0a',
    colorText: '#0a0a0a',
    colorTextSecondary: '#5c5e62',
    colorDanger: '#c10007',
    colorBackground: '#ffffff',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    fontSizeBase: '15px',
    borderRadius: '6px'
  }
}

// Never throws: after a load error Stripe has already destroyed the element itself, and destroying it again throws
const destroy = () => {
  const previous = element

  element = undefined
  elements = undefined
  mounted = undefined
  emit('ready', false)

  try {
    previous?.destroy()
  } catch {
    // Already destroyed: nothing left to tear down
  }
}

/** Whether Stripe already has the payment of this intent: Stripe confirmed it, nothing is left to pay */
const isReceived = (intent?: PaymentIntent) => intent?.status === 'succeeded' || intent?.status === 'requires_capture'

let attempt = 0

const mount = async () => {
  const secret = clientSecret.value

  if (secret && secret === mounted) return

  destroy()

  const current = ++attempt

  if (!secret) {
    state.value = 'loading'
    return
  }

  state.value = 'loading'

  try {
    stripe = await loadStripeClient(settings.publishableKey)
  } catch {
    if (current === attempt) state.value = 'error'
    return
  }

  // A payment Stripe already has, like one made before the tab was closed, isn't asked for again: the element would
  // refuse its intent anyway. When the intent can't be read, the element shows, and says what it can
  const { paymentIntent } = await stripe.retrievePaymentIntent(secret).catch(() => ({ paymentIntent: undefined }))

  // A newer session, or the component gone, meanwhile
  if (current !== attempt || !container.value) return

  if (isReceived(paymentIntent) || paymentIntent?.status === 'requires_action') {
    if (isReceived(paymentIntent)) received(secret)
    mounted = secret
    state.value = isReceived(paymentIntent) ? 'received' : 'action'
    emit('ready', true)

    return
  }

  if (import.meta.dev && props.session?.data?.capture_method !== settings.captureMethod) {
    console.warn(`[checkout] The Stripe intent captures "${String(props.session?.data?.capture_method)}", the storefront's capture setting is "${settings.captureMethod}": set NUXT_PUBLIC_STRIPE_CAPTURE_METHOD to match the backend's Stripe provider.`)
  }

  elements = stripe.elements({ clientSecret: secret, locale: stripeLocale(language.value), appearance, loader: 'always' })
  element = elements.create('payment', {
    layout: 'tabs',
    readOnly: !!props.disabled,
    // The cart's billing address, see `billingDetails`
    fields: { billingDetails: { name: 'never', email: 'never', phone: 'never', address: 'never' } }
  })

  // Ready once it shows, complete or not: an incomplete form is Stripe's to point out, a validation error from
  // `confirmPayment` with the field marked, rather than a payment step that says it isn't ready
  element.on('ready', () => {
    if (current === attempt) emit('ready', true)
  })
  element.on('change', (event) => {
    if (current !== attempt) return

    if (event.complete) renewed.value = false
    emit('change', event.complete)
  })
  // Stripe destroyed the element: it's forgotten, so "Try again", or the next session's client secret, creates a new
  // one, like after the intent was canceled while the element loaded because the total changed in another tab
  element.on('loaderror', async () => {
    if (current !== attempt) return

    element = undefined
    elements = undefined
    mounted = undefined

    // Its intent canceled, like by Medusa after the total changed in another tab while the form loaded: not the
    // connection's fault. The cart is read again, and its new session's form replaces this one by itself
    const read = await stripe?.retrievePaymentIntent(secret).catch(() => undefined)

    if (current !== attempt) return
    if (read?.paymentIntent?.status === 'canceled') return await reload(secret)

    state.value = 'error'
  })

  // A form for another session than the one last shown for this cart: what the shopper typed is gone, see `renewed`
  const sessionId = props.session?.id
  const shown = shownSessions.get(props.cart.id)

  renewed.value = !!shown && !!sessionId && shown !== sessionId
  if (sessionId) shownSessions.set(props.cart.id, sessionId)

  // Shown at once: until it's ready, Stripe's own placeholder shows in it
  state.value = 'ready'
  element.mount(container.value)
  mounted = secret
}

onMounted(() => {
  watch(clientSecret, mount, { immediate: true })
})

/**
 * Reads the cart again, then creates the element for its session: a new session, like after the total changed in
 * another tab, comes with a new client secret, which `mount` follows by itself; the same one is mounted again
 */
const reload = async (secret = clientSecret.value) => {
  destroy()
  state.value = 'loading'

  await cartStore.refresh().catch(() => {})

  if (clientSecret.value && clientSecret.value === secret) await mount()
}

/** After a load error: the cart and its session are read again first, see `reload` */
const retry = () => reload()

onBeforeUnmount(() => {
  attempt++
  destroy()
})

watch(() => props.disabled, (disabled) => {
  element?.update({ readOnly: !!disabled })
})

/** What the element doesn't ask for, see `fields`: the cart's billing address, which Stripe's fields all need */
const billingDetails = () => {
  const address = props.cart.billing_address ?? props.cart.shipping_address

  return {
    name: [address?.first_name, address?.last_name].filter(Boolean).join(' ') || address?.company || '',
    email: props.cart.email ?? '',
    phone: address?.phone ?? '',
    address: {
      line1: address?.address_1 ?? '',
      line2: address?.address_2 ?? '',
      city: address?.city ?? '',
      state: address?.province ?? '',
      postal_code: address?.postal_code ?? '',
      country: (address?.country_code ?? '').toUpperCase()
    }
  }
}

const paidCarts = usePaidCarts()

/**
 * Stripe has the payment of this intent: placing the order only completes the cart from now on, and checkout keeps
 * the cart from a second payment, also after a reload, in another tab, and once Medusa deleted the session, see
 * `usePaidCarts`
 */
const received = (secret: string) => {
  confirmed.add(secret)
  paidCarts.mark(props.cart.id, props.session?.provider_id ?? 'pp_stripe_stripe')
}

/** What an intent's status means for the order, once Stripe has answered */
const intentOutcome = (secret: string, intent: PaymentIntent, error?: StripeError): CheckoutAuthorization => {
  switch (intent.status) {
    case 'succeeded':
    case 'requires_capture':
      received(secret)

      return { ok: true, paid: true }
    // A method that takes time, like a bank debit: completing the cart says it's on its way, see `pending`
    case 'processing':
      return { ok: true }
    case 'requires_action':
      return { ok: false, message: t('payment.stripe.authentication') }
    case 'canceled':
      return { ok: false, message: t('payment.stripe.canceled') }
    default:
      return { ok: false, message: error?.message || intent.last_payment_error?.message || t('payment.stripe.declined') }
  }
}

/**
 * What a failed confirmation means. A card refused, or a field to fix, is Stripe's message, in the shopper's language.
 * Any other error, like a lost connection, doesn't say whether the payment went through, so the intent is read again
 * first: it may well have succeeded. When it can't be read either, the shopper is told the result isn't known yet
 */
const errorOutcome = async (secret: string, error: StripeError): Promise<CheckoutAuthorization> => {
  if (error.type === 'validation_error') return { ok: false, message: error.message || t('payment.stripe.declined'), input: true }
  if (error.type === 'card_error') return { ok: false, message: error.message || t('payment.stripe.declined') }

  const read = await stripe!.retrievePaymentIntent(secret).catch(() => undefined)

  if (!read?.paymentIntent) return { ok: false, message: t('payment.stripe.unknown') }

  return intentOutcome(secret, read.paymentIntent, error)
}

defineExpose<CheckoutPaymentExposed>({
  authorize: async () => {
    const secret = clientSecret.value
    const data = props.session?.data ?? {}

    if (!stripe || !secret || secret !== mounted) return { ok: false, message: t('checkout.payment.notReady') }

    // What Stripe charges is the intent's amount, which Medusa set from the cart's total when the session started.
    // Stripe doesn't check it against anything the shopper saw: the order button shows the cart's total, so they must
    // be the same, in Stripe's minor units, see `toStripeAmount`
    if (!isStripeAmountOf(data, Number(props.cart.total), props.cart.currency_code)) return { ok: false, message: t('payment.stripe.changed') }

    if (confirmed.has(secret)) return { ok: true, paid: true }
    // Medusa reads the intent waiting for the bank and answers `requires_more`: the payment step then calls `resume`
    if (state.value === 'action') return { ok: true }
    if (!elements) return { ok: false, message: t('checkout.payment.notReady') }

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: stripeReturnUrl(localePath('/checkout/return'), props.cart.id),
        payment_method_data: { billing_details: billingDetails() }
      },
      redirect: 'if_required'
    })

    if (error) return errorOutcome(secret, error)

    return intentOutcome(secret, paymentIntent)
  },

  resume: async () => {
    const secret = mounted

    if (!stripe || !secret) return { ok: false, message: t('checkout.payment.notReady') }

    const { error, paymentIntent } = await stripe.handleNextAction({ clientSecret: secret })
    const outcome = error || !paymentIntent ? await errorOutcome(secret, error ?? { type: 'api_error' }) : intentOutcome(secret, paymentIntent)

    if (outcome.ok && confirmed.has(secret)) state.value = 'received'
    // Authentication failed or was abandoned: the intent wants a payment method again, which the element asks for
    else if (!outcome.ok) {
      destroy()
      mount()
    }

    return outcome
  }
})
</script>

<script lang="ts">
/**
 * The session whose form was last shown, loaded or not, per cart, for the page's life: a form for another one replaces
 * it, see `renewed`. Kept outside the component, which the step can create again meanwhile, like while a sign-in hands
 * the cart over to the customer
 */
const shownSessions = new Map<string, string>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-if="state === 'loading'"
      role="status"
    >
      <span class="sr-only">{{ $t('payment.stripe.loading') }}</span>
      <USkeleton class="h-48 w-full rounded-lg" />
    </div>

    <UAlert
      v-else-if="state === 'error'"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="$t('payment.stripe.loadError')"
      role="alert"
      :actions="[{ label: $t('checkout.retry'), color: 'neutral', variant: 'outline', onClick: retry }]"
    />

    <p
      v-else-if="state === 'received' || state === 'action'"
      class="flex items-start gap-2 text-sm/[1.6] text-toned"
    >
      <UIcon
        :name="state === 'received' ? 'i-lucide-circle-check' : 'i-lucide-shield-check'"
        class="mt-0.5 size-4.5 shrink-0"
        :class="state === 'received' ? 'text-success' : 'text-muted'"
      />
      {{ state === 'received' ? $t('payment.stripe.received') : $t('payment.stripe.action') }}
    </p>

    <UAlert
      v-if="state === 'ready' && renewed"
      color="warning"
      variant="subtle"
      icon="i-lucide-refresh-cw"
      :description="$t('checkout.payment.renewed', { total: formatMoney(Number(cart.total ?? 0), cart.currency_code, locale) })"
      role="status"
    />

    <div
      v-show="state === 'ready'"
      ref="container"
    />
  </div>
</template>
