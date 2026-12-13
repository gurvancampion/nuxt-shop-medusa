<script setup lang="ts">
const { t } = useI18n()

// The addresses come with the customer, the same data as the account shell's. A 401 has already sent the visitor to
// sign in: the page renders nothing meanwhile
const { data: customer, error } = await useCustomer()

if (error.value && !isUnauthorized(error.value)) throw toFatalError(error.value, t('account.toast.error.get'))

usePageSeo({
  title: () => t('account.addresses.title'),
  description: () => t('account.addresses.description')
})
</script>

<template>
  <AccountAddresses
    v-if="customer"
    :addresses="customer.addresses ?? []"
  />
</template>
