<script setup lang="ts">
import type { VNode } from 'vue'

import { formatMoney } from '@shopify/hydrogen'

const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

defineSlots<{
  /** Rendered before the checkout button, side by side with it */
  default?: () => VNode[]
}>()

const cost = useCart(state => state.data.cost)
const checkoutUrl = useCart(state => state.data.checkoutUrl)
const pending = useCart(state => state.pending.cost === true || state.revalidating)
const discountAllocations = useCart(state => state.data.discountAllocations)

const { locale } = useI18n()

const format = (amount: number, currencyCode: string) => formatMoney({ amount: String(amount), currencyCode }, { locale: locale.value }).toString()

// Shopify returns one allocation per discounted line, so the amounts add up to one row per code
const discounts = computed(() => {
  const totals = new Map<string, number>()

  for (const allocation of discountAllocations.value ?? []) {
    const label = ('code' in allocation && allocation.code) || ('title' in allocation && allocation.title) || ''

    totals.set(label, (totals.get(label) ?? 0) + Number(allocation.discountedAmount.amount))
  }

  return [...totals].map(([label, amount]) => ({ label, amount }))
})

const savings = computed(() => discounts.value.reduce((sum, discount) => sum + discount.amount, 0))

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="w-full">
    <dl
      class="flex flex-col transition-opacity"
      :class="[lg ? 'gap-2.5' : 'gap-2', { 'opacity-50': pending }]"
      :aria-busy="pending"
    >
      <div
        class="flex justify-between gap-4"
        :class="lg ? 'text-[15px]' : 'text-sm'"
      >
        <dt class="text-muted">
          {{ $t('cart.subtotal') }}
        </dt>

        <dd class="tabular-nums">
          <ProductPrice :price="cost.subtotalAmount" />
        </dd>
      </div>

      <div
        v-for="discount in discounts"
        :key="discount.label"
        class="flex justify-between gap-4 text-success"
        :class="lg ? 'text-[15px]' : 'text-sm'"
      >
        <dt class="flex items-center gap-1.5 min-w-0">
          <UIcon
            name="i-lucide-tag"
            class="size-3.5 shrink-0"
          />

          <span class="truncate">{{ discount.label ? $t('cart.discount.amount', { code: discount.label }) : $t('cart.discount.title') }}</span>
        </dt>

        <dd class="tabular-nums font-medium">
          {{ format(-discount.amount, cost.totalAmount.currencyCode) }}
        </dd>
      </div>

      <div
        class="flex justify-between items-baseline gap-4 font-medium"
        :class="lg ? 'text-xl' : 'text-[17px]'"
      >
        <dt>{{ $t('cart.total') }}</dt>

        <dd class="flex items-baseline gap-2 tabular-nums">
          <s
            v-if="savings > 0"
            class="text-dimmed font-normal"
            :class="lg ? 'text-[15px]' : 'text-sm'"
          >
            <span class="sr-only">{{ $t('cart.discount.before') }}</span>
            {{ format(Number(cost.totalAmount.amount) + savings, cost.totalAmount.currencyCode) }}
          </s>

          <ProductPrice :price="cost.totalAmount" />
        </dd>
      </div>
    </dl>

    <p
      class="text-muted"
      :class="lg ? 'mt-2.5 mb-5 text-[13px]' : 'mt-2 mb-4.5 text-xs'"
    >
      {{ $t('cart.taxes') }}
    </p>

    <div :class="{ 'grid grid-cols-2 gap-2': !!$slots.default }">
      <slot />

      <UButton
        :to="checkoutUrl ?? undefined"
        :label="$t('cart.checkout')"
        size="xl"
        class="w-full"
        trailing-icon="i-lucide-arrow-right"
        :disabled="pending || !checkoutUrl"
      />
    </div>
  </div>
</template>
