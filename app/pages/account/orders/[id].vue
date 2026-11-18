<script setup lang="ts">
import type { MoneyV2 } from '#shopify/customer-account'

import { formatMoney } from '@shopify/hydrogen'

definePageMeta({
  validate: route => typeof route.params.id === 'string' && /^\d+$/.test(route.params.id)
})

const { shopify: { shopName } } = useAppConfig()
const { login } = useCustomerAccountSession()
const localePath = useLocalePath()
const { locale } = useI18n()
const route = useRoute()

const id = computed(() => route.params.id as string)

const key = computed(() => `account-order-${id.value}`)

const { data: order, error } = await useCustomerAccountData(key, `#graphql
  query FetchAccountOrder($id: ID!) {
    order(id: $id) {
      ...OrderDetailsFields
    }
  }
`, {
  variables: computed(() => customerOrderInputSchema.parse({
    id: id.value
  })),
  transform: data => data?.order
})

if (error.value?.status === 401) {
  await login({ returnTo: route.fullPath })
} else if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message || $t('account.toast.error.get'),
    fatal: true
  })
} else if (!order.value) {
  throw createError({
    status: 404,
    statusText: `${$t('error.notFound')}: ${route.fullPath}`,
    message: $t('account.orders.notFound'),
    fatal: true
  })
}

const items = computed(() => flattenConnection(order.value?.lineItems))

const date = computed(() => order.value
  ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(order.value.processedAt))
  : '')

const money = (value?: MoneyV2 | null) => value ? formatMoney(value, { locale: locale.value }).toString() : undefined

const totals = computed(() => [
  { label: $t('account.orders.detail.subtotal'), value: money(order.value?.subtotal) },
  { label: $t('account.orders.detail.shipping'), value: money(order.value?.totalShipping) },
  { label: $t('account.orders.detail.tax'), value: money(order.value?.totalTax) }
].filter(row => row.value))

const addresses = computed(() => [
  { label: $t('account.orders.detail.shippingAddress'), value: order.value?.shippingAddress?.formatted },
  { label: $t('account.orders.detail.billingAddress'), value: order.value?.billingAddress?.formatted }
].filter(entry => entry.value?.length))

useSeoMeta({
  title: `${order.value?.name} | ${shopName}`,
  description: $t('account.description')
})
</script>

<template>
  <div>
    <UButton
      :to="localePath('/account/orders')"
      color="neutral"
      variant="ghost"
      icon="i-lucide-arrow-left"
      :label="$t('account.orders.back')"
      :ui="{ leadingIcon: 'size-4' }"
      class="-ms-2 h-8 px-2 text-muted hover:text-highlighted"
    />

    <div class="mt-4 mb-10 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="text-[32px]/[1.15] font-medium text-highlighted">
          {{ $t('account.orders.detail.title', { name: order?.name }) }}
        </h2>

        <p class="mt-2 text-[15px] text-muted">
          {{ $t('account.orders.detail.placed', { date }) }}
        </p>

        <AccountOrderStatuses
          v-if="order"
          :order="order"
          class="mt-3.5"
        />
      </div>

      <UButton
        v-if="order?.statusPageUrl"
        :to="order.statusPageUrl"
        target="_blank"
        color="neutral"
        variant="soft"
        size="lg"
        :label="$t('account.orders.detail.manage')"
        trailing-icon="i-lucide-arrow-up-right"
      />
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
              <NuxtImg
                provider="shopify"
                :src="item.image?.url"
                :alt="item.image?.altText ?? item.title ?? ''"
                width="144"
                height="144"
                class="size-18 shrink-0 rounded-lg bg-elevated object-cover"
              />

              <div class="min-w-0 grow">
                <p class="text-[15px] font-medium text-highlighted wrap-break-word">
                  {{ item.title }}
                </p>

                <p
                  v-if="item.variantTitle"
                  class="mt-0.5 text-sm text-muted"
                >
                  {{ item.variantTitle }}
                </p>

                <p class="mt-0.5 text-sm text-muted">
                  {{ $t('account.orders.detail.quantity', { count: item.quantity }) }}
                </p>
              </div>

              <span class="text-[15px] font-medium whitespace-nowrap text-highlighted">
                {{ money(item.totalPrice) }}
              </span>
            </li>
          </ul>
        </section>

        <div
          v-if="addresses.length"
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
                v-for="line in address.value"
                :key="line"
                class="block"
              >
                {{ line }}
              </span>
            </address>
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
            <dd>{{ money(order?.totalPrice) }}</dd>
          </div>
        </dl>
      </UCard>
    </div>
  </div>
</template>
