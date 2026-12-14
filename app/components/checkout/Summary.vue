<script setup lang="ts">
import type { CartLine } from '#shared/cart'

import { cartLines } from '#shared/cart'

/**
 * Checkout's order summary: the cart's lines, the discount code field and the summary rows of the cart page, with
 * shipping and tax once they're known. The lines can't be changed here, the cart page can. No agent tool: the discount
 * field's is left out, see `app/layouts/checkout.vue`
 */
defineProps<{
  /** The order is being placed: the codes can't change meanwhile */
  placing?: boolean
}>()

const cart = useCart()
const { locale } = useI18n()

const lines = computed(() => cartLines(cart.cart.value))
const alert = computed(() => cart.alert.value)

// A line's amount before its promotions, which the summary takes off on their own rows, like the order view
const money = (line: CartLine) => line.amount ? formatMoney(line.amount.originalAmount, line.amount.currencyCode, locale.value) : ''
</script>

<template>
  <section
    aria-labelledby="checkout-summary"
    class="flex flex-col gap-6"
  >
    <h2
      id="checkout-summary"
      class="text-xl font-medium text-highlighted"
    >
      {{ $t('checkout.summary.title') }}
    </h2>

    <UAlert
      v-if="alert"
      color="warning"
      variant="subtle"
      icon="i-lucide-info"
      :title="alert.title"
      :description="alert.description"
      role="status"
    />

    <ul class="flex flex-col gap-4">
      <li
        v-for="line in lines"
        :key="line.id ?? line.variantId"
        class="flex items-center gap-4"
      >
        <UChip
          :text="line.quantity"
          size="3xl"
          color="neutral"
          :ui="{ base: 'min-w-5 h-5 px-1 text-[11px] font-medium tabular-nums' }"
        >
          <UAvatar
            :src="line.thumbnail"
            :alt="line.title"
            icon="i-lucide-image"
            width="128"
            height="128"
            class="size-16 rounded-lg"
          />
        </UChip>

        <div class="min-w-0 grow">
          <p class="text-sm font-medium text-highlighted wrap-break-word">
            {{ line.title }}
          </p>

          <p
            v-if="line.variantTitle"
            class="text-[13px] text-muted"
          >
            {{ line.variantTitle }}
          </p>

          <p class="sr-only">
            {{ $t('checkout.summary.quantity', { count: line.quantity }) }}
          </p>
        </div>

        <span class="text-sm whitespace-nowrap tabular-nums text-highlighted">
          {{ money(line) }}
        </span>
      </li>
    </ul>

    <CartDiscounts
      :agent-tool="false"
      :disabled="placing"
    />

    <CartSummary
      checkout
      class="border-t border-default pt-5"
    />
  </section>
</template>
