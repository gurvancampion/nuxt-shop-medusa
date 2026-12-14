<script setup lang="ts">
import type { VNode } from 'vue'

import { cartSummary } from '#shared/cart'

const props = withDefaults(defineProps<{
  /** `md` for the drawer and checkout, `lg` for the cart page */
  size?: 'md' | 'lg'
  /**
   * In checkout: no checkout button, and shipping and tax say they come at the next step until the cart has a shipping
   * method and the address they are computed from. Tax then shows even when it is zero
   */
  checkout?: boolean
}>(), {
  size: 'md'
})

defineSlots<{
  /** Rendered before the checkout button, side by side with it */
  default?: () => VNode[]
}>()

const cart = useCart()
const localePath = useLocalePath()

// Medusa's last totals: faded while a change is on its way
const pending = computed(() => cart.pending.value)

// The address the tax is computed from: checkout's first step sets it. A region with one country sets that country
// on every cart, which isn't enough for a rate that depends on the province or the postal code
const taxed = computed(() => props.checkout && !!cart.cart.value?.shipping_address?.address_1)
const shipped = computed(() => (cart.cart.value?.shipping_methods?.length ?? 0) > 0)

const summary = computed(() => cart.cart.value ? cartSummary(cart.cart.value, { taxed: taxed.value }) : undefined)

const later = computed(() => props.checkout
  ? [...shipped.value ? [] : ['shipping' as const], ...taxed.value ? [] : ['tax' as const]]
  : [])
</script>

<template>
  <div class="w-full">
    <CartSummaryRows
      v-if="summary"
      :summary="summary"
      :size="size"
      :pending="pending"
      :later="later"
    />

    <template v-if="!checkout">
      <p
        class="text-muted"
        :class="size === 'lg' ? 'mt-2.5 mb-5 text-[13px]' : 'mt-2 mb-4.5 text-xs'"
      >
        {{ $t('cart.taxes') }}
      </p>

      <div :class="{ 'grid grid-cols-2 gap-2': !!$slots.default }">
        <slot />

        <UButton
          :to="localePath('/checkout')"
          :label="$t('cart.checkout')"
          size="xl"
          class="w-full"
          trailing-icon="i-lucide-arrow-right"
        />
      </div>
    </template>
  </div>
</template>
