<script setup lang="ts">
import type { CartSummary, CartSummaryRow } from '#shared/cart'

/**
 * The rows of a summary and its total, see `cartSummary`: the cart's in the drawer, on the cart page and in checkout,
 * and an order's on the confirmation and in the account. One rule for all of them, so a purchase reads the same from
 * the cart to the order
 */
const props = withDefaults(defineProps<{
  summary: CartSummary
  /** `md` for the drawer, the order and checkout, `lg` for the cart page */
  size?: 'md' | 'lg'
  /** A change is on its way: the amounts are Medusa's last ones, faded until it answers */
  pending?: boolean
  /** Rows not known yet, said instead of an amount, like checkout's shipping before the shopper chose an option */
  later?: Array<'shipping' | 'tax'>
}>(), {
  size: 'md',
  later: () => []
})

const { locale } = useI18n()

const format = (amount: number) => formatMoney(amount, props.summary.currencyCode, locale.value)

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
const CODE = '⁣'

const label = (row: Pick<CartSummaryRow, 'kind' | 'code' | 'automatic'>) => {
  if (row.kind !== 'discount' || !row.code) return { words: labels.value[row.kind], code: '' }

  const text = row.automatic ? $t('cart.discount.automatic', { code: CODE }) : $t('cart.discount.amount', { code: CODE })
  const [before = '', after = ''] = text.split(CODE)
  const space = before.search(/\S*$/)

  return { words: before.slice(0, space), code: `${before.slice(space)}${row.code}${after}` }
}

// The order of the rows, see `cartSummary`
const ROW_ORDER: CartSummaryRow['kind'][] = ['subtotal', 'discount', 'shipping', 'tax', 'credit']

const rows = computed(() => {
  const shown = props.summary.rows.map(row => ({
    key: `${row.kind}:${row.code ?? ''}`,
    kind: row.kind,
    automatic: !!row.automatic,
    ...label(row),
    value: row.amount < 0 ? `−${format(-row.amount)}` : format(row.amount),
    later: false
  }))

  // A row that isn't known yet goes where its amount would be, before the first row that comes after it: shipping after
  // the discounts and before the tax, whether the tax is known yet or not
  for (const kind of props.later) {
    if (shown.some(row => row.kind === kind) || (kind === 'tax' && props.summary.inclusive)) continue

    const index = shown.findIndex(row => ROW_ORDER.indexOf(row.kind) > ROW_ORDER.indexOf(kind))

    shown.splice(index < 0 ? shown.length : index, 0, {
      key: `${kind}:`,
      kind,
      automatic: false,
      ...label({ kind }),
      value: $t('cart.later'),
      later: true
    })
  }

  return shown
})

const lg = computed(() => props.size === 'lg')
</script>

<template>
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
        :class="{ 'font-medium': row.kind === 'discount', 'text-muted': row.later }"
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
          v-if="summary.undiscounted"
          class="text-muted font-normal"
          :class="lg ? 'text-[15px]' : 'text-sm'"
        >
          <span class="sr-only">{{ $t('cart.discount.before') }}</span>
          {{ format(summary.undiscounted) }}
        </s>

        <span>{{ format(summary.total) }}</span>
      </dd>
    </div>

    <!-- With prices that include tax, how much of the total is tax, rather than a row that would add up wrong -->
    <div
      v-if="summary.includedTax !== undefined"
      class="-mt-1 flex justify-end text-muted tabular-nums"
      :class="lg ? 'text-[13px]' : 'text-xs'"
    >
      <dt class="sr-only">
        {{ $t('cart.tax') }}
      </dt>

      <dd>{{ $t('cart.taxIncluded', { amount: format(summary.includedTax) }) }}</dd>
    </div>
  </dl>
</template>
