<script setup lang="ts">
import type { NuxtError } from '#app'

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

// A 401 has already sent the visitor to sign in: the page renders nothing meanwhile. Moving to another page of the list
// keeps this component, so a later failure shows the error page too
const fail = (error?: NuxtError | null) => error && !isUnauthorized(error) ? toFatalError(error, t('account.toast.error.get')) : undefined

const failure = fail(error.value)
if (failure) throw failure

watch(error, (error) => {
  const failure = fail(error)
  if (failure) showError(failure)
})

// A page past the last one, like an old link after orders went away, starts again from the first
const pastLastPage = computed(() => !!data.value && !data.value.orders.length && !!data.value.count)
const toFirstPage = () => navigateTo(localePath('/account/orders'), { replace: true })

if (pastLastPage.value) await toFirstPage()

watch(pastLastPage, (past) => {
  if (past) toFirstPage()
})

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
