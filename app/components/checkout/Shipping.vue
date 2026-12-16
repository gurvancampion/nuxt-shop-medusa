<script setup lang="ts">
/**
 * Checkout's shipping step: the cart's shipping options for its address, cheapest first, as a radio group. Choosing one
 * sets it on the cart at once, so the summary's shipping and total follow, see `useCheckout().setShippingMethod`
 */
const emit = defineEmits<{
  /** The cart has a shipping method */
  done: []
  /** The shopper wants to change the address, like when no option ships there */
  address: []
}>()

const cart = useCart()
const checkout = useCheckout()
const { locale } = useI18n()

// The options depend on the cart's address and items: they're read again when either changes
const signature = computed(() => {
  const current = cart.cart.value
  const address = current?.shipping_address

  return [
    current?.id,
    address?.country_code,
    address?.province,
    address?.postal_code,
    address?.city,
    ...(current?.items ?? []).map(item => `${item.variant_id}:${item.quantity}`)
  ].join('|')
})

const { data: rates, status, refresh } = useAsyncData(
  () => `checkout:shipping:${signature.value}`,
  () => checkout.shippingRates(),
  { default: () => [] as ShippingRate[] }
)

/** The option on the cart, see `CHECKOUT_CART_FIELDS` */
const chosen = computed(() => cart.cart.value?.shipping_methods?.[0]?.shipping_option_id ?? undefined)

// What the radio group shows: the shopper's last choice while it's on its way, the cart's otherwise
const selected = ref<string | undefined>(chosen.value)
const setting = ref(0)
const error = ref<string>()

watch(chosen, (value) => {
  if (!setting.value) selected.value = value
})

const choose = async (optionId: string) => {
  if (!optionId || (optionId === chosen.value && !setting.value)) return

  selected.value = optionId
  error.value = undefined
  setting.value++

  try {
    await checkout.setShippingMethod(optionId)
  } catch {
    error.value = $t('checkout.shipping.setError')
  } finally {
    setting.value--

    // The last answer decides, like after a failure: the cart's option shows again
    if (!setting.value) selected.value = chosen.value
  }
}

const money = (amount: number) => formatMoney(amount, cart.cart.value?.currency_code ?? 'usd', locale.value)

const items = computed(() => rates.value.map(rate => ({
  value: rate.id,
  label: rate.name,
  description: rate.description,
  disabled: rate.unavailable || rate.amount === undefined
})))

// The rate of a radio item, for its slots
const rateOf = (item: { value?: unknown }) => rates.value.find(rate => rate.id === item.value)

const price = (rate?: ShippingRate) => {
  if (!rate) return ''
  if (rate.amount === undefined) return $t('checkout.shipping.unpriced')

  return rate.amount === 0 ? $t('checkout.shipping.free') : money(rate.amount)
}

const ready = computed(() => !!chosen.value && !setting.value && !cart.pending.value)

const idle = () => !setting.value && !cart.pending.value

// Resolves once the choice on its way, and any other change of the cart, has answered
const settled = () => idle()
  ? Promise.resolve()
  : new Promise<void>((resolve) => {
      const stop = watch(idle, (done) => {
        if (!done) return

        stop()
        resolve()
      })
    })

const continuing = ref(false)

// A click while the choice is being saved, like right after choosing, waits for it and goes on: it isn't lost. Not
// after the choice failed, which the shopper is told about
const onContinue = async () => {
  if (continuing.value) return

  continuing.value = true

  try {
    await settled()
  } finally {
    continuing.value = false
  }

  if (ready.value && !error.value) emit('done')
}

const busy = computed(() => !!setting.value || continuing.value)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div
      v-if="status === 'pending' && !rates.length"
      class="flex flex-col gap-3"
      role="status"
    >
      <span class="sr-only">{{ $t('checkout.shipping.loading') }}</span>
      <USkeleton
        v-for="index in 2"
        :key="index"
        class="h-18 w-full rounded-lg"
      />
    </div>

    <UAlert
      v-else-if="status === 'error'"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="$t('checkout.shipping.error')"
      role="alert"
      :actions="[{ label: $t('checkout.retry'), color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
    />

    <UAlert
      v-else-if="!rates.length"
      color="warning"
      variant="subtle"
      icon="i-lucide-truck"
      :title="$t('checkout.shipping.none')"
      role="alert"
      :actions="[{ label: $t('checkout.errors.links.information'), color: 'neutral', variant: 'outline', onClick: () => emit('address') }]"
    />

    <!-- Named on the radio group itself: a legend would only name the fieldset inside it. Each option is named by its
      label, its name, price and delivery time -->
    <URadioGroup
      v-else
      :model-value="selected"
      :items="items"
      :aria-label="$t('checkout.shipping.legend')"
      variant="card"
      :ui="{ fieldset: 'gap-3', wrapper: 'w-full', item: 'p-4' }"
      @update:model-value="choose(String($event))"
    >
      <template #label="{ item }">
        <span class="flex w-full flex-wrap items-baseline justify-between gap-x-4">
          <span>{{ item.label }}</span>
          <span class="tabular-nums">{{ price(rateOf(item)) }}</span>
        </span>
      </template>

      <template #description="{ item }">
        {{ rateOf(item)?.unavailable ? $t('checkout.shipping.unavailable') : item.description }}
        <template v-if="rateOf(item)?.calculated && rateOf(item)?.amount !== undefined">
          · {{ $t('checkout.shipping.calculated') }}
        </template>
      </template>
    </URadioGroup>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="error"
      role="alert"
    />

    <div>
      <UButton
        size="xl"
        :label="$t('checkout.shipping.continue')"
        :trailing-icon="busy ? 'i-lucide-loader-circle' : 'i-lucide-arrow-right'"
        :ui="{ trailingIcon: busy ? 'animate-spin' : '' }"
        :aria-disabled="(!chosen && !busy) || undefined"
        :aria-busy="busy || undefined"
        :class="{ 'opacity-75': busy, 'opacity-75 cursor-not-allowed': !chosen && !busy }"
        @click="onContinue"
      />
    </div>
  </div>
</template>
