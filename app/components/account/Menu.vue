<script setup lang="ts">
// The header's account button and panel. Links to the account until sign-in is ported to Medusa
const localePath = useLocalePath()
</script>

<template>
  <UButton
    :to="localePath('/account')"
    icon="i-lucide-user-round"
    color="neutral"
    variant="ghost"
    square
    :aria-label="$t('account.label')"
  />
</template>
