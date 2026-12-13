<script setup lang="ts">
// One of the signed-in customer's orders, by Medusa's order id like `order_01...`
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()

const id = computed(() => route.params.id as string)

// `GET /store/orders/:id` answers anyone who has the id. The customer's own list, filtered by the id, only holds the
// order when it is theirs, so another customer's order is answered like an unknown one. So is an id that can't be an
// order's, without asking Medusa. The format is checked here rather than in the route's `validate`, which runs before
// the customer middleware: a visitor who isn't signed in goes to sign in whatever the id
const { data: order, error } = await useCustomerData(() => `customer:order:${id.value}`, medusa => /^order_[0-9a-z]+$/i.test(id.value)
  ? medusa.store.order.list({ id: id.value, fields: ORDER_FIELDS, limit: 1 }).then(({ orders }) => orders[0] ?? null)
  : Promise.resolve(null))

// A 401 has already sent the visitor to sign in: the page renders nothing meanwhile
if (error.value) {
  if (!isUnauthorized(error.value)) throw toFatalError(error.value, t('account.toast.error.get'))
} else if (!order.value) {
  throw notFound(t('account.orders.notFound'))
}

usePageSeo({
  title: () => order.value ? t('account.orders.detail.title', { name: orderNumber(order.value) }) : undefined,
  description: () => t('account.description')
})
</script>

<template>
  <div v-if="order">
    <UButton
      :to="localePath('/account/orders')"
      color="neutral"
      variant="ghost"
      icon="i-lucide-arrow-left"
      :label="$t('account.orders.back')"
      :ui="{ leadingIcon: 'size-4' }"
      class="-ms-2 mb-4 h-8 px-2 text-muted hover:text-highlighted"
    />

    <AccountOrderView :order="order" />
  </div>
</template>
