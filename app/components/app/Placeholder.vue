<script setup lang="ts">
// Stands in for a page while the store moves from Shopify to Medusa, see `legacy/`
const route = useRoute()
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('placeholder.title')"
      :description="$t('placeholder.description')"
    />

    <p class="text-center text-sm text-muted">
      <code>{{ route.path }}</code>
    </p>
  </UContainer>
</template>
