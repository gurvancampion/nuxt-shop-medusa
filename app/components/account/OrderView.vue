<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

/**
 * An order: its number, date and statuses, its items, addresses, shipping method and totals. It shows an order
 * requested with `ORDER_FIELDS`, and assumes no customer: the account's order page shows the customer's own orders,
 * checkout's confirmation page an order read by its id. Anything above the heading, like a link back, goes in the
 * page, anything beside it, like an action, in the `actions` slot
 */
const props = defineProps<{
  order: HttpTypes.StoreOrder
}>()

defineSlots<{
  actions?: () => unknown
}>()

const { locale } = useI18n()
const { language } = useLocalization()

const items = computed(() => props.order.items ?? [])

const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' })
  .format(new Date(props.order.created_at)))

const money = (value?: number | null) => typeof value === 'number' ? formatMoney(value, props.order.currency_code, locale.value) : undefined

// Medusa's total is the items' and shipping's subtotals, plus tax, minus discounts and store credit. The order routes
// give the subtotals and tax to everyone, but not the discounts before tax, so the discount is what's left of the total
const discount = computed(() => {
  const { item_subtotal: items, shipping_subtotal: shipping, tax_total: tax, total } = props.order
  const value = Math.round((items + shipping + tax - total) * 10_000) / 10_000

  return value > 0 ? value : undefined
})

const totals = computed(() => [
  { label: $t('account.orders.detail.subtotal'), value: money(props.order.item_subtotal) },
  { label: $t('account.orders.detail.discount'), value: discount.value && `−${money(discount.value)}` },
  { label: $t('account.orders.detail.shipping'), value: money(props.order.shipping_subtotal) },
  { label: $t('account.orders.detail.tax'), value: money(props.order.tax_total) }
].filter(row => row.value))

const addresses = computed(() => [
  { label: $t('account.orders.detail.shippingAddress'), value: props.order.shipping_address },
  { label: $t('account.orders.detail.billingAddress'), value: props.order.billing_address }
].flatMap(({ label, value }) => value
  ? [{ label, lines: [addressName(value), ...addressLines(value, language.value), value.phone].filter(Boolean) }]
  : []))

const shippingMethods = computed(() => (props.order.shipping_methods ?? []).map(method => ({
  id: method.id,
  name: method.name,
  amount: money(method.subtotal ?? method.amount)
})))
</script>

<template>
  <div>
    <div class="mb-10 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="text-[32px]/[1.15] font-medium text-highlighted">
          {{ $t('account.orders.detail.title', { name: orderNumber(order) }) }}
        </h2>

        <p class="mt-2 text-[15px] text-muted">
          {{ $t('account.orders.detail.placed', { date }) }}
        </p>

        <AccountOrderStatuses
          :order="order"
          class="mt-3.5"
        />
      </div>

      <slot name="actions" />
    </div>

    <div class="grid items-start gap-12 md:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <section aria-labelledby="order-items-title">
          <h3
            id="order-items-title"
            class="mb-2 text-xl font-medium text-highlighted"
          >
            {{ $t('account.orders.detail.items') }}
          </h3>

          <ul>
            <li
              v-for="item in items"
              :key="item.id"
              class="flex items-center gap-4 border-b border-default py-4"
            >
              <UAvatar
                :src="item.thumbnail ?? undefined"
                :alt="item.product_title ?? item.title"
                icon="i-lucide-image"
                width="144"
                height="144"
                class="size-18 rounded-lg"
              />

              <div class="min-w-0 grow">
                <p class="text-[15px] font-medium text-highlighted wrap-break-word">
                  {{ item.product_title ?? item.title }}
                </p>

                <p
                  v-if="item.variant_title"
                  class="mt-0.5 text-sm text-muted"
                >
                  {{ item.variant_title }}
                </p>

                <p class="mt-0.5 text-sm text-muted">
                  {{ $t('account.orders.detail.quantity', { count: item.quantity }) }}
                </p>
              </div>

              <span class="text-[15px] font-medium whitespace-nowrap text-highlighted">
                {{ money(item.subtotal) }}
              </span>
            </li>
          </ul>
        </section>

        <div
          v-if="addresses.length || shippingMethods.length"
          class="mt-10 grid gap-6 md:grid-cols-2"
        >
          <section
            v-for="address in addresses"
            :key="address.label"
          >
            <h3 class="mb-2.5 text-base font-medium text-highlighted">
              {{ address.label }}
            </h3>

            <address class="text-sm/[1.7] text-muted not-italic">
              <span
                v-for="(line, index) in address.lines"
                :key="index"
                class="block"
              >
                {{ line }}
              </span>
            </address>
          </section>

          <section v-if="shippingMethods.length">
            <h3 class="mb-2.5 text-base font-medium text-highlighted">
              {{ $t('account.orders.detail.shippingMethod') }}
            </h3>

            <p
              v-for="method in shippingMethods"
              :key="method.id"
              class="text-sm/[1.7] text-muted"
            >
              {{ method.name }} &middot; {{ method.amount }}
            </p>
          </section>
        </div>
      </div>

      <UCard
        as="section"
        variant="soft"
        aria-labelledby="order-summary-title"
        :ui="{ root: 'bg-elevated' }"
      >
        <h3
          id="order-summary-title"
          class="mb-4 text-xl font-medium text-highlighted"
        >
          {{ $t('account.orders.detail.summary') }}
        </h3>

        <dl class="text-sm">
          <div
            v-for="row in totals"
            :key="row.label"
            class="flex justify-between gap-4 py-1.5"
          >
            <dt class="text-muted">
              {{ row.label }}
            </dt>
            <dd>{{ row.value }}</dd>
          </div>

          <div class="mt-2.5 flex justify-between gap-4 border-t border-inverted/8 pt-3.5 text-base font-medium text-highlighted">
            <dt>{{ $t('account.orders.detail.total') }}</dt>
            <dd>{{ money(order.total) }}</dd>
          </div>
        </dl>
      </UCard>
    </div>
  </div>
</template>
