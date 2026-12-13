<script setup lang="ts">
const { t } = useI18n()

// The same data as the account shell's, so the greeting follows a new name. A 401 has already sent the visitor to sign
// in: the page renders nothing meanwhile
const { data: customer, error } = await useCustomer()

if (error.value && !isUnauthorized(error.value)) throw toFatalError(error.value, t('account.toast.error.get'))

usePageSeo({
  title: () => t('account.profile.title'),
  description: () => t('account.description')
})
</script>

<template>
  <AccountProfile
    v-if="customer"
    :customer="customer"
  />
</template>
