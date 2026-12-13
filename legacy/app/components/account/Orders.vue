<script setup lang="ts">
import type { OrderDetailsFieldsFragment, OrderFieldsFragment } from '#shopify/customer-account'

defineProps<{
  orders: (OrderFieldsFragment & Partial<Pick<OrderDetailsFieldsFragment, 'fulfillmentStatus'>>)[]
}>()

const localePath = useLocalePath()
</script>

<template>
  <section>
    <h2 class="mb-6 text-2xl/[1.25] font-medium text-highlighted">
      {{ $t('account.orders.title') }}
    </h2>

    <div
      v-if="orders?.length"
      class="flex flex-col gap-3"
    >
      <AccountOrder
        v-for="order in orders"
        :key="order.id"
        :order="order"
      />
    </div>

    <UEmpty
      v-else
      icon="i-lucide-package-open"
      :description="$t('account.orders.empty')"
      :actions="[{ label: $t('account.orders.browse'), to: localePath('/'), size: 'xl', class: 'mt-2 min-w-60' }]"
    />
  </section>
</template>
