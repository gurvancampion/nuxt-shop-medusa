<script setup lang="ts">
import type { Cart } from '#shared/cart'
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
 * "Place order" reads the cart again and places the order only for the total the button showed. It asks the provider's
 * component to authorize, see `CheckoutPaymentExposed`, then completes the cart, see `completeCart`. When Medusa says
 * the payment needs one more step, the component finishes it and the cart is completed again. A failure keeps the
 * shopper here, with the message and the cart as Medusa left it.
 *
 * A cart this browser saw paid, see `usePaidCarts`, is never offered a payment again, even once Medusa deleted the
 * session that took the payment: the step shows no provider and starts no session. While that session is there,
 * "Place order" only completes the cart again; without it, the step says the payment was received, the order wasn't
 * placed, not to pay again, and how to reach the store, until the cart is completed. Or, once Medusa refunded the
 * payment, that it did, see `isRefunded`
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
const nuxtApp = useNuxtApp()
const localePath = useLocalePath()
const { t, locale } = useI18n()

const current = computed(() => cart.cart.value!)
const free = computed(() => isFreeCart(current.value))
// Read with the cart gone too: the step outlives it for a moment, like after "Start a new cart", see `startNewCart`
const regionId = computed(() => cart.cart.value?.region_id ?? '')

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

const paidCarts = usePaidCarts()
/**
 * This cart's payment, when this browser saw it go through, read once the page has hydrated, or the cart's metadata
 * says it did, see `usePaidCarts`
 */
const paidCart = computed(() => paidCarts.get(cart.cart.value?.id, cart.cart.value))
/** Medusa refunded the paid cart's payment: no order can use it anymore, see `isRefunded` */
const refunded = computed(() => !!paidCart.value && isRefunded(cart.cart.value))
/**
 * The session that took the payment, while Medusa keeps it and the payment wasn't refunded: completing the cart again
 * can still place the order
 */
const paidSession = computed(() => {
  const record = paidCart.value

  return record && !refunded.value ? current.value.payment_collection?.payment_sessions?.find(item => item.provider_id === record.provider) : undefined
})
const paidAlert = useTemplateRef<{ $el: HTMLElement }>('paidAlert')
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
  // A paid cart never gets a new session from here, see `paidCart`
  if (paidCart.value || free.value || !provider.value) return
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
  paidCarts.load()

  if (!cart.pending.value) ensureSession()

  // The paid state shows: the record goes on the cart too, for another browser holding it, see `markCart`. Not while
  // the order is being placed: an order that goes through writes nothing
  watch(() => props.placing ? undefined : paidCart.value, (record) => {
    if (record) paidCarts.markCart(current.value.id, record.provider, current.value)
  }, { immediate: true })
})

// The record released meanwhile, like by another tab that opened the order: the cart is read again, and the page opens
// its order once it finds it completed, see `useCart().completed`, rather than show this step's form for it
const rechecking = ref(false)

watch(paidCart, async (record, previous) => {
  // This tab's own order, being opened, releases it too
  if (props.placing || record || !previous || !paidCarts.isReleased(cart.cart.value?.id)) return

  rechecking.value = true

  try {
    await cart.refresh()
  } finally {
    rechecking.value = false
  }
})

const money = (amount: number) => formatMoney(amount, current.value.currency_code, locale.value)

const providerItems = computed(() => providers.value.map(item => ({
  value: item.id,
  label: t(`payment.${item.label}.title`),
  icon: item.icon
})))

// Placing the order
type ErrorLink = NonNullable<CompletionAction['link']> | 'contact'

interface PlaceError {
  message: string
  link?: ErrorLink
  /** The payment went through: the title says so */
  paid?: boolean
  /**
   * What the alert is about, so it goes once that's no longer true: `input`, what the shopper typed, like an incomplete
   * card form, until the form is complete; `ready`, a provider not ready yet, until it is
   */
  kind?: 'input' | 'ready'
}

const error = ref<PlaceError>()
const status = ref('')
const alert = useTemplateRef<{ $el: HTMLElement }>('alert')

const setPlacing = (value: boolean) => emit('update:placing', value)

const fail = async (message: string, options: Omit<PlaceError, 'message'> = {}) => {
  error.value = { message, ...options }
  status.value = ''
  setPlacing(false)

  await nextTick()
  alert.value?.$el.focus()
}

watch(providerReady, (ready) => {
  if (ready && error.value?.kind === 'ready') error.value = undefined
})

const onProviderChange = (complete: boolean) => {
  if (complete && error.value?.kind === 'input') error.value = undefined
}

// The total and currency the button shows, in the currency's minor unit, like `money` rounds it. Throws for a total
// that isn't a number, inside what `place` handles
const shownTotal = (cart: Cart) => `${toMinorUnits(Number(cart.total ?? 0), currencyDigits(cart.currency_code))} ${cart.currency_code}`

/** The order is placed, or was meanwhile, like by another tab: the page opens it, see `useCart().completed` */
const placed = (cartId: string, orderId?: string) => {
  status.value = t('checkout.payment.placed')

  if (orderId) return checkout.finish(orderId, cartId)

  setPlacing(false)
}

/** The step is gone, like after the shopper left checkout: no more reads for a refund, see `failPaid` */
let disposed = false

onScopeDispose(() => {
  disposed = true
})

/**
 * The order wasn't placed and the payment went through: never a payment form again, see `paidCart`. While the session
 * that took it is there, a failure that completing again can fix says to place the order again in a moment, and any
 * other, like an item sold out, how to reach the store. Without the session, the step's own alert says it all.
 *
 * Stripe's webhook gets to the payment a few seconds later, and Medusa refunds it when it can't place the order either:
 * the cart is read again meanwhile, and the step's alert then says the payment was refunded, see `waitForRefund`
 */
const failPaid = async (failure: CompletionFailure) => {
  if (paidSession.value) {
    // `owner` here is a cart Medusa couldn't tell is theirs: one that's someone else's is gone, see `paidElsewhere`
    const retry = ['payment', 'pending', 'busy', 'unreachable', 'unknown', 'owner'].includes(completionAction(failure).message)
    const cartId = current.value.id

    await fail(t(retry ? 'checkout.errors.paid' : 'checkout.errors.paidContact'), { paid: true, link: retry ? undefined : 'contact' })

    const refundedNow = await waitForRefund(async () => {
      await cart.refresh()

      return isRefunded(cart.cart.value)
    }, () => !disposed && !!error.value?.paid && cart.cart.value?.id === cartId)

    if (!refundedNow) return

    error.value = undefined

    await nextTick()

    return paidAlert.value?.$el.focus()
  }

  error.value = undefined
  status.value = ''
  setPlacing(false)

  await nextTick()
  paidAlert.value?.$el.focus()
}

/**
 * A paid cart that isn't the visitor's anymore, like one a signed-in customer's browser set aside once it found the
 * cart belongs to another account, see `useCart`: this step can't show it, and the return route shows the paid state
 * for any cart this browser recorded, see `pages/checkout/return.vue`. The order is still being placed meanwhile, so
 * the page doesn't swap the step for an empty cart first
 */
const paidElsewhere = (cartId: string) => nuxtApp.runWithContext(() => navigateTo(localePath({ path: '/checkout/return', query: { cart_id: cartId } }), { replace: true }))

/** A paid cart: completed again, with the session that took the payment, never paid again */
const completePaid = async (cartId: string) => {
  if (!paidSession.value) return await failPaid('session')

  const outcome = await checkout.complete(cartId)

  if (outcome.type === 'order') return await placed(cartId, outcome.orderId)

  await cart.refresh()

  if (cart.completed.value === cartId) return placed(cartId)
  if (cart.cart.value?.id !== cartId) return await paidElsewhere(cartId)

  return await failPaid(outcome.failure)
}

const place = async () => {
  if (props.placing) return

  setPlacing(true)
  error.value = undefined
  status.value = t('checkout.payment.placing')

  try {
    // What the button said when it was pressed: the order is placed for this total, or not at all. And the session the
    // provider's form was made for: a form for a new session is a new form, see `formPerSession`
    const shown = shownTotal(current.value)
    const cartId = current.value.id
    const shownSession = session.value?.id

    // The changes on their way first, like a code being applied, then the cart read again, for a change made elsewhere
    // meanwhile, like a quantity in another tab: the order is for the cart they leave
    await cart.settle()
    await cart.refresh()

    if (cart.completed.value === cartId) return placed(cartId)
    if (cart.cart.value?.id !== cartId) {
      return paidCarts.get(cartId) ? await paidElsewhere(cartId) : await fail(t('checkout.errors.missing'), { link: 'home' })
    }
    if (paidCart.value) return await completePaid(cartId)
    if (shownTotal(current.value) !== shown) return await fail(t('checkout.errors.changed', { total: money(current.value.total ?? 0) }))

    let paid = false

    if (!free.value) {
      const item = provider.value

      if (!item) return await fail(t('checkout.payment.none'))

      await ensureSession(true)

      if (!session.value) return await fail(t('checkout.payment.sessionError'))

      // Medusa replaced the session meanwhile, like after the total changed and came back: the form shown was for the
      // old one, and the new form is empty
      if (item.formPerSession && session.value.id !== shownSession) {
        return await fail(t('checkout.payment.renewed', { total: money(current.value.total ?? 0) }), { kind: 'input' })
      }

      if (!providerReady.value || !providerComponent.value) return await fail(t('checkout.payment.notReady'), { kind: 'ready' })

      // A signed-in customer pays only for their own cart, before any money moves: the session may have started while
      // the cart was theirs, see `useCart().mayOrder`
      if (!await cart.mayOrder(cartId)) return await fail(t('checkout.errors.owner'))

      const authorization = await providerComponent.value.authorize()

      if (!authorization.ok) {
        // The session may have changed, like an intent canceled: the step shows it as it is now
        await cart.refresh()

        return await fail(authorization.message, { kind: authorization.input ? 'input' : undefined })
      }

      paid = !!authorization.paid

      // Recorded before the cart is completed: whatever happens next, this cart is never paid again
      if (paid) paidCarts.mark(cartId, item.id)
    }

    let outcome = await checkout.complete(cartId)

    // The bank asks for one more step on the same session, like an authentication: the provider finishes it, then the
    // cart is completed again
    const resume = providerComponent.value?.resume

    if (outcome.type === 'failure' && outcome.failure === 'requires_more' && resume && provider.value) {
      const resumed = await resume()

      if (!resumed.ok) {
        await cart.refresh()

        return await fail(resumed.message)
      }

      if (resumed.paid) {
        paid = true
        paidCarts.mark(cartId, provider.value.id)
      }

      outcome = await checkout.complete(cartId)
    }

    if (outcome.type === 'order') return await placed(cartId, outcome.orderId)

    // Medusa left the cart as it was: what it holds now shows, like the stock or a session it deleted. Or the order was
    // placed and its answer got lost on the way, after the tries: the page then finds the cart completed and opens the
    // order, see `useCart().completed`
    await cart.refresh()

    if (cart.completed.value === cartId) return placed(cartId)
    if ((paid || paidCarts.get(cartId)) && cart.cart.value?.id !== cartId) return await paidElsewhere(cartId)
    if (paid || paidCart.value) return await failPaid(outcome.failure)

    const action = completionAction(outcome.failure)

    return await fail(t(`checkout.errors.${action.message}`), { link: action.link })
  } catch {
    return await fail(t('checkout.errors.unknown'))
  }
}

const followLink = (link: ErrorLink) => {
  if (link === 'cart') return navigateTo(localePath('/cart'))
  if (link === 'home') return navigateTo(localePath('/'))
  if (link === 'contact') return navigateTo(localePath('/pages/contact'))

  emit('step', link)
}

/**
 * Leaves the paid cart to the store, and lets the shopper go on with a new one: the paid one stays recorded. The cart
 * is dropped once the home page shows, like a sign-out drops it: no answer still on its way brings it back, see
 * `useCart().abandon`. This step is still there at that moment, and reads the cart gone, see `regionId`
 */
const startNewCart = async () => {
  nuxtApp.hooks.hookOnce('page:finish', () => cart.abandon())
  await navigateTo(localePath('/'))
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- The paid cart's order was opened elsewhere: it opens here too, see `rechecking` -->
    <p
      v-if="rechecking"
      class="text-[15px] text-toned"
      role="status"
    >
      {{ $t('checkout.payment.placed') }}
    </p>

    <!-- A paid cart: no provider, no form, see `paidCart` -->
    <template v-else-if="paidCart">
      <p
        v-if="paidSession"
        class="flex items-start gap-2 text-sm/[1.6] text-toned"
      >
        <UIcon
          name="i-lucide-circle-check"
          class="mt-0.5 size-4.5 shrink-0 text-success"
        />
        {{ $t('checkout.paid.received') }}
      </p>

      <UAlert
        v-else
        ref="paidAlert"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="$t(refunded ? 'checkout.paid.refundedTitle' : 'checkout.errors.paidTitle')"
        :description="$t(refunded ? 'checkout.paid.refunded' : 'checkout.paid.description')"
        role="alert"
        tabindex="-1"
        :actions="refunded
          ? [
            { label: $t('checkout.paid.newCart'), color: 'neutral', onClick: startNewCart },
            { label: $t('checkout.errors.links.contact'), color: 'neutral', variant: 'outline', to: localePath('/pages/contact') }
          ]
          : [
            { label: $t('checkout.errors.links.contact'), color: 'neutral', to: localePath('/pages/contact') },
            { label: $t('checkout.paid.newCart'), color: 'neutral', variant: 'outline', onClick: startNewCart }
          ]"
      />
    </template>

    <p
      v-else-if="free"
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
      <!-- Named on the radio group itself, like the shipping options: a legend would only name the fieldset inside it -->
      <URadioGroup
        v-model="providerId"
        :items="providerItems"
        :aria-label="$t('checkout.payment.legend')"
        variant="card"
        :disabled="placing"
        :ui="{ fieldset: 'gap-3', wrapper: 'w-full', item: 'p-4' }"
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
        @change="onProviderChange"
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
      :title="$t(error.paid ? 'checkout.errors.paidTitle' : error.kind === 'input' ? 'checkout.errors.inputTitle' : 'checkout.errors.title')"
      :description="error.message"
      role="alert"
      tabindex="-1"
      :actions="error.link ? [{ label: $t(`checkout.errors.links.${error.link}`), color: 'neutral', variant: 'outline', onClick: () => followLink(error!.link!) }] : undefined"
    />

    <div
      v-if="!rechecking && (!paidCart || paidSession)"
      class="flex flex-col gap-3"
    >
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
