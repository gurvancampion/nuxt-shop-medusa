<script setup lang="ts">
import type { VNode } from 'vue'

import type { CartSummaryRow } from '#shared/cart'

import { cartSummary } from '#shared/cart'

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

const cart = useCart()
const { locale } = useI18n()

// Medusa's last totals: faded while a change is on its way
const pending = computed(() => cart.pending.value)
const summary = computed(() => cart.cart.value ? cartSummary(cart.cart.value) : undefined)

const format = (amount: number) => summary.value ? formatMoney(amount, summary.value.currencyCode, locale.value) : ''

const labels = computed(() => ({
  subtotal: $t('cart.subtotal'),
  discount: $t('cart.discount.title'),
  shipping: $t('cart.shipping'),
  tax: $t('cart.tax'),
  credit: $t('cart.credit')
}))

// One row per promotion, named by its code: a code the shopper entered, or an automatic discount, which they can't
// remove. A promotion's row reads as an amount taken off. Its label is split around the code, so the words can wrap
// while the code, with the punctuation next to it like `(` and `)`, stays whole on its line
const CODE = '\u2063'

const label = (row: CartSummaryRow) => {
  if (row.kind !== 'discount' || !row.code) return { words: labels.value[row.kind], code: '' }

  const text = row.automatic ? $t('cart.discount.automatic', { code: CODE }) : $t('cart.discount.amount', { code: CODE })
  const [before = '', after = ''] = text.split(CODE)
  const space = before.search(/\S*$/)

  return { words: before.slice(0, space), code: `${before.slice(space)}${row.code}${after}` }
}

const rows = computed(() => (summary.value?.rows ?? []).map(row => ({
  key: `${row.kind}:${row.code ?? ''}`,
  kind: row.kind,
  automatic: !!row.automatic,
  ...label(row),
  value: row.amount < 0 ? `−${format(-row.amount)}` : format(row.amount)
})))

const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div class="w-full">
    <dl
      class="flex flex-col transition-opacity"
      :class="[lg ? 'gap-2.5' : 'gap-2', { 'opacity-50': pending }]"
      :aria-busy="pending"
    >
      <!-- A promotion's amount sits beside its label, and goes under it only when the code can't fit beside it -->
      <div
        v-for="row in rows"
        :key="row.key"
        class="flex flex-wrap justify-between gap-x-4 gap-y-0.5"
        :class="[lg ? 'text-[15px]' : 'text-sm', { 'text-success': row.kind === 'discount' }]"
      >
        <!-- At least as wide as the code, up to the whole row: the words wrap around it, and the code only breaks when
          it's wider than the row -->
        <dt
          v-if="row.kind === 'discount'"
          class="grow basis-0 min-w-[min(100%,min-content)]"
        >
          <UIcon
            :name="row.automatic ? 'i-lucide-badge-percent' : 'i-lucide-tag'"
            class="size-3.5 me-1.5 align-[-0.125em]"
          />{{ row.words }}<span
            v-if="row.code"
            class="inline-block max-w-full wrap-break-word"
          >{{ row.code }}</span>
        </dt>

        <dt
          v-else
          class="text-muted"
        >
          {{ row.words }}
        </dt>

        <dd
          class="ms-auto shrink-0 whitespace-nowrap tabular-nums"
          :class="{ 'font-medium': row.kind === 'discount' }"
        >
          {{ row.value }}
        </dd>
      </div>

      <div
        class="flex justify-between items-baseline gap-4 font-medium"
        :class="lg ? 'text-xl' : 'text-[17px]'"
      >
        <dt>{{ $t('cart.total') }}</dt>

        <dd class="flex items-baseline gap-2 tabular-nums">
          <s
            v-if="summary?.undiscounted"
            class="text-muted font-normal"
            :class="lg ? 'text-[15px]' : 'text-sm'"
          >
            <span class="sr-only">{{ $t('cart.discount.before') }}</span>
            {{ format(summary.undiscounted) }}
          </s>

          <span>{{ summary ? format(summary.total) : '' }}</span>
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

      <!-- Leads to the storefront's checkout once it has its page -->
      <UButton
        :label="$t('cart.checkout')"
        size="xl"
        class="w-full"
        trailing-icon="i-lucide-arrow-right"
        disabled
      />
    </div>
  </div>
</template>
