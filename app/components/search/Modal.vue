<script setup lang="ts">
// The header's search button. Links to the search page until the search palette is ported to Medusa
const localePath = useLocalePath()
</script>

<template>
  <UButton
    :to="localePath('/search')"
    icon="i-lucide-search"
    color="neutral"
    variant="ghost"
    square
    :aria-label="$t('search.label')"
  />
</template>
