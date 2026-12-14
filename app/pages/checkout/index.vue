<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

// Checkout, for the visitor's cart: contact and shipping address, shipping option, then payment. Each step is a
// component of its own, see `app/components/checkout`, and the step open is in the URL, `?step=shipping`, so reloading
// keeps it and the browser's back and forward buttons move between steps. A step can only open once the steps before it
// are done: otherwise the first step still to do opens. Rendered for each visitor with their cart, never cached, and
// with no agent tool, see `app/layouts/checkout.vue`. Checkout needs JavaScript, like the cart
definePageMeta({
  layout: 'checkout',
  checkout: true,
  cart: true
})

const cart = useCart()
const checkout = useCheckout()
const route = useRoute()
const router = useRouter()
const nuxtApp = useNuxtApp()
const localePath = useLocalePath()
const medusa = useMedusa()
const { t } = useI18n()

usePageSeo({ title: () => t('checkout.title') })
useSeoMeta({ robots: 'noindex, nofollow' })

const backend = hasBackend(nuxtApp)
const current = computed(() => cart.cart.value)
const hasLines = computed(() => (current.value?.items?.length ?? 0) > 0)

const requested = computed(() => isCheckoutStep(route.query.step) ? route.query.step : undefined)

const step = computed<CheckoutStepId>(() => {
  const value = current.value

  if (!value) return 'information'

  return requested.value && stepReachable(value, requested.value) ? requested.value : firstOpenStep(value)
})

const stateOf = (id: CheckoutStepId) => {
  if (id === step.value) return 'open'

  return current.value && stepReachable(current.value, id) && CHECKOUT_STEPS.indexOf(id) < CHECKOUT_STEPS.indexOf(step.value) ? 'done' : 'locked'
}

/** Opens a step, as a new entry in the history, so the back button returns to the step before */
const go = (id: CheckoutStepId) => router.push({ query: { ...route.query, step: id } })

// The order is being placed: the cart going away meanwhile is the order's doing, see `watch` below
const placing = ref(false)

onMounted(() => {
  // The URL says which step shows, also when it named none or one the cart can't open yet: the history then has the
  // right step to come back to. Also once a cart read in the browser arrives
  watch([step, hasLines], ([value, lines], old) => {
    const previous = old?.[0]

    if (lines && route.query.step !== value) router.replace({ query: { ...route.query, step: value } })

    // The heading of the step that opens takes the focus, also when the back button opened it
    if (previous && value !== previous) nextTick(() => document.getElementById(`checkout-${value}`)?.focus())
  }, { immediate: true })
})

// The cart went away while the shopper was here, like after the order was placed in another tab: when it's that cart
// that was completed, completing it again gives its order, and the confirmation opens. Medusa answers a completed cart
// with the order it became, it never places a second one. A cart deleted, or replaced by another, just shows
watch(() => current.value?.id, async (id, previous) => {
  if (!previous || id === previous || placing.value) return

  try {
    const { cart: gone } = await medusa.client.fetch<{ cart: HttpTypes.StoreCart }>(`/store/carts/${previous}`, { query: { fields: 'id,completed_at' } })

    if (!gone.completed_at) return

    const outcome = await checkout.complete(previous)

    if (outcome.type === 'order') await checkout.finish(outcome.orderId, previous)
  } catch {
    // The empty cart shows
  }
})

checkout.keepShippingCodes()

// The last order this tab placed, for a checkout opened again from the history once the cart is empty
const lastOrder = ref<string>()

onMounted(() => {
  lastOrder.value = checkout.placed()
})

const titles = computed(() => ({
  information: t('checkout.steps.information'),
  shipping: t('checkout.steps.shipping'),
  payment: t('checkout.steps.payment')
}))

const { language } = useLocalization()

const shippingAddress = computed(() => {
  const address = current.value?.shipping_address

  return address ? [addressName(address), ...addressLines(address, language.value)].filter(Boolean).join(', ') : ''
})

const shippingMethod = computed(() => current.value?.shipping_methods?.[0])

// Checkout needs JavaScript, and says so without it. The `<noscript>` is HTML that Vue renders but doesn't hydrate, see
// `app/pages/account/reset.vue`
const noscript = computed(() => {
  const text = t('checkout.noscript').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  return `<noscript><p class="mx-auto mb-8 max-w-xl rounded-lg bg-elevated/50 px-4 py-3 text-sm text-default">${text}</p></noscript>`
})
</script>

<template>
  <UContainer class="py-10 pb-24">
    <h1 class="sr-only">
      {{ $t('checkout.title') }}
    </h1>

    <!-- eslint-disable vue/no-v-html -- the text is escaped, see `noscript` -->
    <div
      class="contents"
      v-html="noscript"
    />
    <!-- eslint-enable vue/no-v-html -->

    <UAlert
      v-if="!backend"
      color="warning"
      variant="subtle"
      icon="i-lucide-plug-zap"
      :title="$t('checkout.unavailable')"
      class="mx-auto max-w-xl"
    />

    <div
      v-else-if="!cart.ready.value"
      class="mx-auto flex max-w-xl flex-col gap-4"
      role="status"
    >
      <span class="sr-only">{{ $t('checkout.loading') }}</span>
      <USkeleton class="h-8 w-1/2" />
      <USkeleton class="h-40 w-full" />
    </div>

    <UAlert
      v-else-if="!current && cart.alert.value"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="cart.alert.value.title"
      role="alert"
      class="mx-auto max-w-xl"
      :actions="[{ label: $t('checkout.retry'), color: 'neutral', variant: 'outline', onClick: () => cart.refresh() }]"
    />

    <UEmpty
      v-else-if="!hasLines"
      icon="i-lucide-shopping-bag"
      :title="$t('checkout.empty.title')"
      :description="lastOrder ? $t('checkout.empty.placed') : $t('checkout.empty.description')"
      :actions="[
        ...(lastOrder ? [{ label: $t('checkout.empty.order'), to: localePath(`/checkout/confirmation/${lastOrder}`), color: 'neutral' as const }] : []),
        { label: $t('cart.continue'), to: localePath('/'), color: lastOrder ? 'neutral' as const : 'primary' as const, variant: lastOrder ? 'outline' as const : 'solid' as const }
      ]"
      class="mx-auto max-w-xl"
    />

    <div
      v-else-if="current"
      class="mx-auto grid max-w-290 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16"
    >
      <div>
        <CheckoutStep
          id="information"
          :number="1"
          :title="titles.information"
          :state="stateOf('information')"
          @edit="go('information')"
        >
          <CheckoutInformation @done="go('shipping')" />

          <template #summary>
            <p>{{ current.email }}</p>
            <p>{{ shippingAddress }}</p>
          </template>
        </CheckoutStep>

        <CheckoutStep
          id="shipping"
          :number="2"
          :title="titles.shipping"
          :state="stateOf('shipping')"
          @edit="go('shipping')"
        >
          <CheckoutShipping
            @done="go('payment')"
            @address="go('information')"
          />

          <template #summary>
            <p v-if="shippingMethod">
              {{ shippingMethod.name }}
            </p>
          </template>
        </CheckoutStep>

        <CheckoutStep
          id="payment"
          :number="3"
          :title="titles.payment"
          :state="stateOf('payment')"
        >
          <CheckoutPayment
            v-model:placing="placing"
            @step="go"
          />
        </CheckoutStep>
      </div>

      <UCard
        as="aside"
        variant="soft"
        :ui="{ root: 'bg-elevated', body: 'p-6 sm:p-7' }"
        class="lg:sticky lg:top-6"
      >
        <CheckoutSummary :placing="placing" />
      </UCard>
    </div>
  </UContainer>
</template>
