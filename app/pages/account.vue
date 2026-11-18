<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

definePageMeta({
  middleware: 'shopify:customer-account'
})

const { login } = useCustomerAccountSession()
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()

const { data: customer, error } = await useCustomerAccountData('account-customer', `#graphql
  query FetchAccountCustomer {
    customer {
      firstName
      lastName
    }
  }
`, {
  transform: data => data?.customer
})

if (error.value?.status === 401) {
  await login({ returnTo: route.fullPath })
} else if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message || t('account.toast.error.get'),
    fatal: true
  })
}

const name = computed(() => [customer.value?.firstName, customer.value?.lastName].filter(Boolean).join(' '))

const links = computed<NavigationMenuItem[]>(() => [
  // Stays selected on an order's page
  { label: t('account.orders.title'), to: localePath('/account/orders'), active: route.path.startsWith(localePath('/account/orders')) },
  { label: t('account.profile.title'), to: localePath('/account/profile') },
  { label: t('account.addresses.title'), to: localePath('/account/addresses') }
])

useSeoMeta({
  robots: 'noindex, nofollow'
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="name ? $t('account.greeting', { name }) : $t('account.welcome')"
      :ui="{ root: 'pb-7' }"
    >
      <form
        method="post"
        action="/account/logout"
        class="mt-3.5"
      >
        <UButton
          type="submit"
          color="error"
          variant="soft"
          size="sm"
          icon="i-lucide-log-out"
          :label="$t('account.logout')"
        />
      </form>
    </UPageHeader>

    <UNavigationMenu
      :items="links"
      variant="link"
      color="neutral"
      highlight
      highlight-color="primary"
      :aria-label="$t('account.label')"
    />

    <div class="max-w-240 mx-auto pt-12">
      <NuxtPage />
    </div>
  </UContainer>
</template>
