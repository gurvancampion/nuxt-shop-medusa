<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

// The account pages' header, tabs and sign-out button, around the current account page, see `app/pages/account.vue`
const { signOut } = useCustomerSession()
const localePath = useLocalePath()
const route = useRoute()
const toast = useToast()
const { t } = useI18n()

// A 401 has already sent the visitor to sign in
const { data: customer, error } = await useCustomer()

if (error.value && !isUnauthorized(error.value)) throw toFatalError(error.value, t('account.toast.error.get'))

const name = computed(() => [customer.value?.first_name, customer.value?.last_name].filter(Boolean).join(' '))

const links = computed<NavigationMenuItem[]>(() => [
  // Stays selected on an order's page
  { label: t('account.orders.title'), to: localePath('/account/orders'), active: route.path.startsWith(localePath('/account/orders')) },
  { label: t('account.profile.title'), to: localePath('/account/profile') },
  { label: t('account.addresses.title'), to: localePath('/account/addresses') }
])

const signingOut = ref(false)

const onSignOut = async () => {
  signingOut.value = true

  try {
    await signOut()

    toast.add({ title: t('signIn.toast.signedOut'), color: 'success' })
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="name ? $t('account.greeting', { name }) : $t('account.welcome')"
      :ui="{ root: 'pb-7' }"
    >
      <UButton
        color="error"
        variant="soft"
        size="sm"
        icon="i-lucide-log-out"
        :loading="signingOut"
        :label="$t('account.logout')"
        class="mt-3.5"
        @click="onSignOut"
      />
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
      <slot />
    </div>
  </UContainer>
</template>
