<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

defineProps<{
  orders: HttpTypes.StoreOrder[]
  /** Every order of the customer, on every page */
  count: number
}>()

const page = defineModel<number>('page', { default: 1 })

const localePath = useLocalePath()
const route = useRoute()

// Each page has its own URL, like `?page=2`, so the pagination is made of links
const to = (page: number) => ({ path: route.path, query: { ...route.query, page: page > 1 ? page : undefined } })
</script>

<template>
  <section>
    <h2 class="mb-6 text-2xl/[1.25] font-medium text-highlighted">
      {{ $t('account.orders.title') }}
    </h2>

    <div
      v-if="orders.length"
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

    <UPagination
      v-if="count > ORDERS_PER_PAGE"
      v-model:page="page"
      :total="count"
      :items-per-page="ORDERS_PER_PAGE"
      :to="to"
      color="neutral"
      variant="ghost"
      active-color="neutral"
      active-variant="soft"
      class="mt-8 flex justify-center"
    />
  </section>
</template>
