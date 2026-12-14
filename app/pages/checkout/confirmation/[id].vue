<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

// The order just placed, by Medusa's order id like `order_01...`. `GET /store/orders/:id` answers anyone who has the
// id, so the page opens without an account, like from the address bar after the tab was closed: the id is the key,
// long and random, and the page is never cached nor indexed. It is read with the catalog client, which sends no
// customer token: the order is the same signed in or not. An id that can't be an order's is answered like an unknown
// one, without asking Medusa
definePageMeta({
  layout: 'checkout',
  checkout: true
})

const route = useRoute()
const localePath = useLocalePath()
const nuxtApp = useNuxtApp()
const catalog = useCatalogClient()
const medusa = useMedusa()
const { t } = useI18n()

const id = computed(() => route.params.id as string)

if (!hasBackend(nuxtApp) || !isOrderId(id.value)) throw notFound(t('checkout.confirmation.notFound'))

// Whether the order is the signed-in customer's, to link to it in their account. Only that is kept: the customer's id
// stays out of the page's payload. The account's order page asks Medusa again, with the token
const { data, error } = await useAsyncData(() => `checkout:order:${id.value}`, () => withTimeout(async () => {
  const found = await catalog.store.order
    .retrieve(id.value, { fields: `${ORDER_FIELDS},customer_id` })
    .then(({ order }) => order)
    .catch((error: { status?: number }) => {
      if (error?.status === 404) return null

      throw error
    })

  if (!found) return null

  const { customer_id: customerId, ...order } = found
  const token = await medusa.client.getToken()

  return {
    order: order as HttpTypes.StoreOrder,
    mine: !!customerId && isCustomerToken(token) && readCustomerToken(token)?.customerId === customerId
  }
}, CATALOG_TIMEOUT))

const order = computed(() => data.value?.order)

if (error.value) throw toFatalError(error.value)
if (!order.value) throw notFound(t('checkout.confirmation.notFound'))

usePageSeo({
  title: () => t('checkout.confirmation.title'),
  description: () => t('checkout.confirmation.description')
})
useSeoMeta({ robots: 'noindex, nofollow' })

const heading = useTemplateRef('heading')

// The page replaced checkout: the focus starts on its heading, so a screen reader hears the order went through
onMounted(() => heading.value?.focus())
</script>

<template>
  <UContainer
    v-if="order"
    class="max-w-290 py-10 pb-24"
  >
    <div class="mb-12 flex flex-col items-start gap-3">
      <UIcon
        name="i-lucide-circle-check"
        class="size-8 text-primary"
      />
      <h1
        ref="heading"
        tabindex="-1"
        class="text-[32px]/[1.15] font-medium text-highlighted outline-none"
      >
        {{ $t('checkout.confirmation.title') }}
      </h1>
      <p class="max-w-prose text-muted">
        {{ $t('checkout.confirmation.description') }}
        <template v-if="order.email">
          {{ $t('checkout.confirmation.email', { email: order.email }) }}
        </template>
      </p>
      <p class="max-w-prose text-sm text-muted">
        {{ $t('checkout.confirmation.keep') }}
      </p>
    </div>

    <AccountOrderView :order="order">
      <template #actions>
        <div class="flex flex-wrap gap-3">
          <UButton
            v-if="data?.mine"
            :to="localePath(`/account/orders/${order.id}`)"
            color="neutral"
            :label="$t('checkoutAccount.confirmation.account')"
          />
          <UButton
            :to="localePath('/')"
            color="neutral"
            variant="outline"
            :label="$t('checkout.confirmation.continue')"
          />
        </div>
      </template>
    </AccountOrderView>
  </UContainer>
</template>
