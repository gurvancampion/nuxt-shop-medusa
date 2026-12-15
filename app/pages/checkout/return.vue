<script setup lang="ts">
import { CART_COOKIE, isCartId } from '#shared/cart'

// Where a payment that left the site comes back, like a bank's page: `/checkout/return?cart_id=cart_…`, with Stripe's
// own parameters added, the payment intent and its client secret. The page completes the cart named in the URL, then
// opens its order, see `useCheckout().finish`, which forgets the visitor's cart only when it's the one completed: a
// wallet payment's own cart leaves the visitor's cart alone.
//
// The URL is anyone's to write, so the cart id is only used to complete that cart and open its order, which Medusa
// allows anyone with the id, and Stripe's parameters aren't used at all: Medusa reads the payment's status from Stripe
// itself when it completes the cart. The server redirects them away before the page renders, see
// `server/middleware/checkout-query.ts`, the page drops them too if a navigation in the browser brings them, and
// checkout's URLs send no `Referer`, see `nuxt.config.ts`. Completing twice gives the same order, so the URL opened
// again, or after Stripe's webhook completed the cart, opens it too. Checkout's layout: no agent tool, `no-store`,
// `noindex`, and `/checkout` is disallowed for crawlers
definePageMeta({
  layout: 'checkout'
})

const route = useRoute()
const router = useRouter()
const nuxtApp = useNuxtApp()
const localePath = useLocalePath()
const checkout = useCheckout()
const cart = useCart()
const medusa = useMedusa()
const paidCarts = usePaidCarts()
const { t } = useI18n()

usePageSeo({ title: () => t('checkout.return.title') })
useSeoMeta({ robots: 'noindex, nofollow' })

const cartId: string | undefined = isCartId(route.query.cart_id) ? route.query.cart_id : undefined

/**
 * - `completing`: the cart is being completed, also while the server renders
 * - `placed`: the order is opening
 * - `pending`: the payment is still processing, or its confirmation hasn't arrived yet: completing again later gives the
 *   order, and Stripe's webhook completes the cart by itself
 * - `failed`: the payment wasn't made, like a payment declined or canceled at the bank: the shopper pays again
 * - `error`: the order wasn't placed for another reason, see `message`
 * - `unknown`: Medusa couldn't be asked, or didn't say: checking again is safe
 * - `missing`: no cart with that id, or no id
 * - `paid`: the payment went through and the order wasn't placed: never pay again, the store places the order or
 *   refunds the payment. This browser recorded the payment, or Medusa's session says it, see `usePaidCarts`. Or Medusa
 *   refunded it already, see `refunded`
 */
type ReturnState = 'completing' | 'placed' | 'pending' | 'failed' | 'error' | 'unknown' | 'missing' | 'paid'

const state = ref<ReturnState>(cartId && hasBackend(nuxtApp) ? 'completing' : 'missing')
const message = ref('')
/** The paid cart's payment was refunded, see `isRefunded`: read with the paid state, then a few times while it shows */
const refunded = ref(false)
const alert = useTemplateRef<{ $el: HTMLElement }>('alert')

// A cart id that can't be one is answered like an unknown cart, without asking Medusa, and without Nuxt's error page,
// which would keep the address with Stripe's parameters
if (import.meta.server && state.value === 'missing') setResponseStatus(useRequestEvent()!, 404)

/** Whether the cart paid for is the visitor's cart, rather than a wallet payment's own: checkout then pays it again */
const isVisitorCart = () => !!cartId && (cart.cart.value?.id === cartId || readBrowserCookie(CART_COOKIE) === cartId)

/** The page is gone, like after the shopper left it: no more reads for a refund */
let disposed = false

onScopeDispose(() => {
  disposed = true
})

/** How long to wait for a payment's confirmation before saying it's on its way, see `pending` */
const PENDING_TRIES = 4
const PENDING_DELAY = 3000

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const show = async (value: ReturnState, text = '') => {
  state.value = value
  message.value = text

  await nextTick()
  alert.value?.$el.focus()
}

const complete = async () => {
  if (!cartId) return show('missing')

  state.value = 'completing'

  // Stripe's webhook needs a few seconds to complete a cart whose payment is still being confirmed
  for (let tries = 1; ; tries++) {
    const outcome = await checkout.complete(cartId)

    if (outcome.type === 'order') {
      state.value = 'placed'

      return checkout.finish(outcome.orderId, cartId)
    }

    const { failure } = outcome

    if (failure === 'pending' && tries < PENDING_TRIES) {
      await wait(PENDING_DELAY)
      continue
    }

    // A payment that went through, recorded by this browser or still in Medusa's session, like a bank's payment whose
    // order failed on an item sold out meanwhile: checkout then never offers to pay this cart again. A failure that
    // says the payment wasn't made, or no cart, isn't asked about
    if (!['declined', 'requires_more', 'unpaid', 'missing'].includes(failure) && !paidCarts.get(cartId)) {
      const provider = await readPaymentReceived(medusa, cartId)

      if (provider) paidCarts.mark(cartId, provider)
    }

    // The visitor's cart is shown as Medusa left it, like a session to start again
    if (isVisitorCart()) await cart.refresh()

    const paid = paidCarts.get(cartId)

    if (paid && failure !== 'missing') {
      // The record goes on the cart too, for another browser holding it, see `markCart`
      paidCarts.markCart(cartId, paid.provider)

      refunded.value = await readRefunded(medusa, cartId)

      await show('paid')

      // Stripe's webhook may still be on its way, and Medusa refunds the payment when it can't place the order either
      if (!refunded.value && await waitForRefund(() => readRefunded(medusa, cartId), () => !disposed && state.value === 'paid')) {
        refunded.value = true

        await show('paid')
      }

      return
    }

    switch (failure) {
      case 'pending':
        return show('pending')
      case 'declined':
      case 'requires_more':
      case 'unpaid':
        return show('failed', t('checkout.return.declined'))
      case 'session':
        return show('failed', t('checkout.return.unpaid'))
      case 'missing':
        return show('missing')
      case 'stock':
      case 'shipping':
      case 'address':
      case 'empty':
        return show('error', t(`checkout.errors.${failure}`))
      default:
        return show('unknown')
    }
  }
}

onMounted(async () => {
  paidCarts.load()

  // Stripe said the payment went through, see `PAID_RETURN_COOKIE`: recorded before completing, so a failure keeps the
  // cart from a second payment. A bank's redirect is Stripe's, the only provider that leaves the site
  const paidHint = readBrowserCookie(PAID_RETURN_COOKIE)

  if (paidHint !== null) {
    writeBrowserCookie(PAID_RETURN_COOKIE, null, { path: location.pathname, maxAge: 0, secure: location.protocol === 'https:' })

    if (cartId && paidHint === cartId) paidCarts.mark(cartId, 'pp_stripe_stripe')
  }

  // Only the cart id stays in the address bar and the history entry, see `server/middleware/checkout-query.ts`
  if (Object.keys(route.query).some(key => key !== 'cart_id') || (route.query.cart_id && !cartId)) {
    await router.replace({ query: cartId ? { cart_id: cartId } : {} })
  }

  if (state.value === 'completing') await complete()
  else await show(state.value)
})

const actions = computed(() => {
  const back = isVisitorCart()
    ? { label: t('checkout.return.back'), to: localePath({ path: '/checkout', query: { step: 'payment' } }), color: 'neutral' as const }
    : { label: t('checkout.errors.links.home'), to: localePath('/'), color: 'neutral' as const }
  const again = { label: t('checkout.return.again'), color: 'neutral' as const, variant: 'outline' as const, onClick: () => complete() }

  switch (state.value) {
    case 'pending':
    case 'unknown':
      return [again, { ...back, variant: 'outline' as const }]
    case 'missing':
      return [{ label: t('checkout.errors.links.home'), to: localePath('/'), color: 'neutral' as const }]
    case 'paid':
      return [{ label: t('checkout.errors.links.contact'), to: localePath('/pages/contact'), color: 'neutral' as const }, { ...back, variant: 'outline' as const }]
    default:
      return [back]
  }
})

const alerts = computed(() => ({
  pending: { color: 'warning' as const, icon: 'i-lucide-clock', title: t('checkout.return.pending'), description: t('checkout.return.pendingDescription') },
  failed: { color: 'error' as const, icon: 'i-lucide-circle-alert', title: t('checkout.return.failed'), description: message.value },
  error: { color: 'error' as const, icon: 'i-lucide-circle-alert', title: t('checkout.errors.title'), description: `${message.value} ${t('checkout.return.contact')}` },
  unknown: { color: 'warning' as const, icon: 'i-lucide-circle-help', title: t('checkout.return.unknown'), description: t('checkout.return.unknownDescription') },
  missing: { color: 'warning' as const, icon: 'i-lucide-search-x', title: t('checkout.return.missing'), description: t('checkout.return.missingDescription') },
  paid: refunded.value
    ? { color: 'error' as const, icon: 'i-lucide-circle-alert', title: t('checkout.paid.refundedTitle'), description: t('checkout.paid.refunded') }
    : { color: 'error' as const, icon: 'i-lucide-circle-alert', title: t('checkout.errors.paidTitle'), description: t('checkout.paid.description') }
}))

// Checkout needs JavaScript, and says so without it, see `app/pages/checkout/index.vue`
const noscript = computed(() => {
  const text = t('checkout.noscript').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  return `<noscript><p class="mx-auto mb-8 max-w-xl rounded-lg bg-elevated/50 px-4 py-3 text-sm text-default">${text}</p></noscript>`
})
</script>

<template>
  <UContainer class="py-10 pb-24">
    <h1 class="sr-only">
      {{ $t('checkout.return.title') }}
    </h1>

    <!-- eslint-disable vue/no-v-html -- the text is escaped, see `noscript` -->
    <div
      class="contents"
      v-html="noscript"
    />
    <!-- eslint-enable vue/no-v-html -->

    <div
      v-if="state === 'completing' || state === 'placed'"
      class="mx-auto flex max-w-xl items-center justify-center gap-3 py-12 text-[15px] text-toned"
      role="status"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-5 shrink-0 animate-spin"
      />
      {{ state === 'placed' ? $t('checkout.payment.placed') : $t('checkout.return.completing') }}
    </div>

    <UAlert
      v-else
      ref="alert"
      :color="alerts[state].color"
      variant="subtle"
      :icon="alerts[state].icon"
      :title="alerts[state].title"
      :description="alerts[state].description"
      :actions="actions"
      role="alert"
      tabindex="-1"
      class="mx-auto max-w-xl"
    />
  </UContainer>
</template>
