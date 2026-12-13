<script setup lang="ts">
import type { OrderDetailsFieldsFragment, OrderFieldsFragment } from '#shopify/customer-account'

const props = defineProps<{
  order: Pick<OrderFieldsFragment, 'financialStatus'> & Partial<Pick<OrderDetailsFieldsFragment, 'fulfillmentStatus'>>
}>()

const statuses = computed(() => [
  props.order.financialStatus && {
    label: $t(`account.orders.status.${props.order.financialStatus}`),
    color: orderFinancialColors[props.order.financialStatus] ?? 'neutral'
  },
  props.order.fulfillmentStatus && {
    label: $t(`account.orders.fulfillment.${props.order.fulfillmentStatus}`),
    color: orderFulfillmentColors[props.order.fulfillmentStatus] ?? 'neutral'
  }
].filter(status => !!status))
</script>

<template>
  <div
    v-if="statuses.length"
    class="flex flex-wrap gap-1.5"
  >
    <UBadge
      v-for="status in statuses"
      :key="status.label"
      :color="status.color"
      variant="soft"
      :label="status.label"
    />
  </div>
</template>
