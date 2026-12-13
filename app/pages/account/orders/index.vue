<script setup lang="ts">
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()

// The page of the list, `?page=2`, newest orders first
const page = computed(() => Math.max(1, Number.parseInt(String(route.query.page ?? 1), 10) || 1))

const { data, error } = await useCustomerData(() => `customer:orders:${page.value}`, medusa => medusa.store.order.list({
  fields: ORDER_LIST_FIELDS,
  order: '-created_at',
  limit: ORDERS_PER_PAGE,
  offset: (page.value - 1) * ORDERS_PER_PAGE
}))

// A 401 has already sent the visitor to sign in: the page renders nothing meanwhile
if (error.value && !isUnauthorized(error.value)) throw toFatalError(error.value, t('account.toast.error.get'))

// A page past the last one, like an old link after orders went away, starts again from the first
if (data.value && !data.value.orders.length && data.value.count) await navigateTo(localePath('/account/orders'), { replace: true })

usePageSeo({
  title: () => t('account.orders.title'),
  description: () => t('account.description')
})
</script>

<template>
  <AccountOrders
    v-if="data"
    :orders="data.orders"
    :count="data.count"
    :page="page"
  />
</template>
