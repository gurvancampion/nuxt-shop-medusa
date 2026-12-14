<script setup lang="ts">
import type { Component } from 'vue'

/**
 * Checkout's payment step: the providers the storefront implements among those Medusa enables for the cart's region,
 * as a radio group, the chosen provider's component, and "Place order".
 *
 * The payment session starts here, once the address and the shipping are set, since this step only opens then. Medusa
 * deletes the cart's sessions whenever its total or currency changes, like after a code, a quantity changed in another
 * tab, or the shipping: the step then starts a new one for the cart as it is now, see `currentPaymentSession`. A cart
 * with nothing to pay needs no session.
 *
 * "Place order" asks the provider's component to authorize, see `CheckoutPaymentExposed`, then completes the cart, see
 * `completeCart`. A failure keeps the shopper here, with the message and the cart as Medusa left it
 */
const props = defineProps<{
  /** The order is being placed, see `placing` on the page: the page ignores the cart going away meanwhile */
  placing?: boolean
}>()

const emit = defineEmits<{
  'update:placing': [placing: boolean]
  /** Go back to a step, from a failure's link */
  'step': [step: CheckoutStepId]
}>()

const cart = useCart()
const checkout = useCheckout()
const localePath = useLocalePath()
const { t, locale } = useI18n()

const current = computed(() => cart.cart.value!)
const free = computed(() => isFreeCart(current.value))
const regionId = computed(() => current.value.region_id ?? '')

// The ids only in the payload: the providers hold their components
const { data: enabledIds, status: providersStatus, refresh: refreshProviders } = useAsyncData(
  () => `checkout:providers:${regionId.value}`,
  () => regionId.value ? checkout.enabledPaymentProviders(regionId.value) : Promise.resolve([]),
  { default: () => [] as string[] }
)

const providers = computed(() => checkoutPaymentProviders(enabledIds.value))

// The provider the shopper chose, else the cart session's, else the first one offered. Computed, so the server renders
// it once the providers are loaded, like the browser
const chosenProvider = ref<string>()

const providerId = computed({
  get: () => {
    const list = providers.value
    const offered = (id?: string) => id && list.some(provider => provider.id === id) ? id : undefined

    return offered(chosenProvider.value)
      ?? offered(current.value.payment_collection?.payment_sessions?.find(session => offered(session.provider_id))?.provider_id)
      ?? list[0]?.id
  },
  set: (id) => {
    chosenProvider.value = id
  }
})

const provider = computed(() => providers.value.find(item => item.id === providerId.value))
const session = computed(() => providerId.value ? currentPaymentSession(current.value, providerId.value) : undefined)

// The providers' components load once offered, each in a chunk of its own
const components = new Map<string, Component>()
const component = computed(() => {
  const item = provider.value

  if (!item) return undefined
  if (!components.has(item.id)) components.set(item.id, defineAsyncComponent(item.component))

  return components.get(item.id)
})

const providerReady = ref(false)
const providerComponent = ref<CheckoutPaymentExposed>()

watch(providerId, () => {
  providerReady.value = false
})

// Starting the session: one at a time, and only once for the same provider, total, currency and sessions, so a session
// Medusa keeps refusing doesn't start new ones forever. A session that changes afterwards, like one its provider
// canceled or marked `error`, starts a new one once. A failure says so, with a way to try again
const starting = ref<Promise<void>>()
const sessionError = ref(false)
let lastStart = ''

const sessionKey = () => [
  providerId.value,
  current.value.total,
  current.value.currency_code,
  ...(current.value.payment_collection?.payment_sessions ?? [])
    .filter(item => item.provider_id === providerId.value)
    .map(item => `${item.id}:${item.status}`)
].join('|')

const ensureSession = async (force = false): Promise<void> => {
  if (free.value || !provider.value) return
  if (starting.value) return starting.value
  if (session.value) return
  if (!force && lastStart === sessionKey()) return

  lastStart = sessionKey()
  sessionError.value = false

  const item = provider.value

  starting.value = checkout.startSession(item.id, item.sessionData?.(current.value))
    .then(() => {
      if (!session.value) sessionError.value = true
    }, () => {
      sessionError.value = true
    })
    .finally(() => {
      // The cart as the start left it, with the session it started, unusable or not
      lastStart = sessionKey()
      starting.value = undefined
    })

  return starting.value
}

// After any change to the cart, its total and currency are Medusa's latest: a session that no longer matches them, or
// none, starts again. Changes still on their way are waited for, so the session is for the cart they leave
watch([() => cart.pending.value, session, () => providerId.value, free, () => props.placing], ([pending]) => {
  if (!pending && !props.placing) ensureSession()
})

onMounted(() => {
  if (!cart.pending.value) ensureSession()
})

const money = (amount: number) => formatMoney(amount, current.value.currency_code, locale.value)

const providerItems = computed(() => providers.value.map(item => ({
  value: item.id,
  label: t(`payment.${item.label}.title`),
  icon: item.icon
})))

// Placing the order
const error = ref<{ message: string, link?: CompletionAction['link'] }>()
const status = ref('')
const alert = useTemplateRef<{ $el: HTMLElement }>('alert')

const setPlacing = (value: boolean) => emit('update:placing', value)

const fail = async (message: string, link?: CompletionAction['link']) => {
  error.value = { message, link }
  status.value = ''
  setPlacing(false)

  await nextTick()
  alert.value?.$el.focus()
}

const place = async () => {
  if (props.placing) return

  setPlacing(true)
  error.value = undefined
  status.value = t('checkout.payment.placing')

  try {
    // The changes on their way first, like a code being applied: the order is for the cart they leave
    await cart.settle()

    const cartId = current.value.id

    if (!free.value) {
      if (!provider.value) return await fail(t('checkout.payment.none'))

      await ensureSession(true)

      if (!session.value) return await fail(t('checkout.payment.sessionError'))
      if (!providerReady.value || !providerComponent.value) return await fail(t('checkout.payment.notReady'))

      const authorization = await providerComponent.value.authorize()

      if (!authorization.ok) return await fail(authorization.message)
    }

    const outcome = await checkout.complete(cartId)

    if (outcome.type === 'order') {
      status.value = t('checkout.payment.placed')

      return await checkout.finish(outcome.orderId, cartId)
    }

    const action = completionAction(outcome.failure)

    // Medusa left the cart as it was: what it holds now shows, like the stock or a session it deleted. Or the order was
    // placed and its answer got lost on the way, after the tries: the page then finds the cart completed and opens the
    // order, see `useCart().completed`
    await cart.refresh()

    if (cart.completed.value === cartId) {
      status.value = t('checkout.payment.placed')

      return setPlacing(false)
    }

    return await fail(t(`checkout.errors.${action.message}`), action.link)
  } catch {
    return await fail(t('checkout.errors.unknown'))
  }
}

const followLink = (link: NonNullable<CompletionAction['link']>) => {
  if (link === 'cart') return navigateTo(localePath('/cart'))
  if (link === 'home') return navigateTo(localePath('/'))

  emit('step', link)
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <p
      v-if="free"
      class="text-[15px] text-toned"
    >
      {{ $t('checkout.payment.free') }}
    </p>

    <div
      v-else-if="providersStatus === 'pending' && !providers.length"
      role="status"
    >
      <span class="sr-only">{{ $t('checkout.payment.loading') }}</span>
      <USkeleton class="h-18 w-full rounded-lg" />
    </div>

    <UAlert
      v-else-if="providersStatus === 'error'"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="$t('checkout.payment.error')"
      role="alert"
      :actions="[{ label: $t('checkout.retry'), color: 'neutral', variant: 'outline', onClick: () => refreshProviders() }]"
    />

    <UAlert
      v-else-if="!providers.length"
      color="warning"
      variant="subtle"
      icon="i-lucide-credit-card"
      :title="$t('checkout.payment.none')"
      role="alert"
    />

    <template v-else>
      <URadioGroup
        v-model="providerId"
        :items="providerItems"
        :legend="$t('checkout.payment.legend')"
        variant="card"
        :disabled="placing"
        :ui="{ legend: 'sr-only', fieldset: 'gap-3', wrapper: 'w-full', item: 'p-4' }"
      >
        <template #label="{ item }">
          <span class="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span class="flex items-center gap-2">
              <UIcon
                v-if="(item as { icon?: string }).icon"
                :name="(item as { icon: string }).icon"
                class="size-4.5 shrink-0"
              />
              {{ item.label }}
            </span>

            <UBadge
              v-if="providers.find(provider => provider.id === item.value)?.test"
              color="warning"
              variant="soft"
              size="sm"
              :label="$t('checkout.payment.test')"
            />
          </span>
        </template>
      </URadioGroup>

      <component
        :is="component"
        v-if="component"
        ref="providerComponent"
        :cart="current"
        :session="session"
        :disabled="placing"
        @ready="providerReady = $event"
      />

      <UAlert
        v-if="sessionError && !starting"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="$t('checkout.payment.sessionError')"
        role="alert"
        :actions="[{ label: $t('checkout.retry'), color: 'neutral', variant: 'outline', onClick: () => ensureSession(true) }]"
      />
    </template>

    <UAlert
      v-if="error"
      ref="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="$t('checkout.errors.title')"
      :description="error.message"
      role="alert"
      tabindex="-1"
      :actions="error.link ? [{ label: $t(`checkout.errors.links.${error.link}`), color: 'neutral', variant: 'outline', onClick: () => followLink(error!.link!) }] : undefined"
    />

    <div class="flex flex-col gap-3">
      <UButton
        size="xl"
        icon="i-lucide-lock"
        :loading="placing"
        :disabled="!free && !providers.length"
        :label="$t('checkout.payment.place', { total: money(current.total ?? 0) })"
        class="w-full justify-center sm:w-auto"
        :aria-describedby="status ? 'checkout-placing' : undefined"
        @click="place"
      />

      <!-- Says the order is being placed, then what came of it, to screen readers -->
      <p
        id="checkout-placing"
        class="sr-only"
        role="status"
      >
        {{ status }}
      </p>
    </div>
  </div>
</template>
