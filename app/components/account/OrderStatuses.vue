<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

const props = defineProps<{
  order: Partial<Pick<HttpTypes.StoreOrder, 'payment_status' | 'fulfillment_status'>>
}>()

const { t } = useI18n()

const statuses = computed(() => [
  props.order.payment_status && {
    label: t(`account.orders.status.${props.order.payment_status}`),
    color: orderPaymentColors[props.order.payment_status] ?? 'neutral'
  },
  props.order.fulfillment_status && {
    label: t(`account.orders.fulfillment.${props.order.fulfillment_status}`),
    color: orderFulfillmentColors[props.order.fulfillment_status] ?? 'neutral'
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
