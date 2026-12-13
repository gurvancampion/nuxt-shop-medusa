<script setup lang="ts">
// Every page under `/account` needs a signed-in customer and renders in the account shell, rendered on the server as
// that customer. The sign-in, registration and password reset pages set their own `customer` and render on their own.
// The shell is its own component, so it fetches the customer again once a visitor who just signed in reaches it
definePageMeta({
  customer: 'required'
})

const route = useRoute()
</script>

<template>
  <AccountShell v-if="route.meta.customer === 'required'">
    <NuxtPage />
  </AccountShell>

  <NuxtPage v-else />
</template>
