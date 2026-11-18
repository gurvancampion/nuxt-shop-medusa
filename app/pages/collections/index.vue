<script setup lang="ts">
const { shopify: { shopName } } = useAppConfig()

useSeoMeta({
  title: `${$t('collection.all')} | ${shopName}`,
  description: $t('collection.description')
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('collection.all')"
      :description="$t('collection.description')"
    />

    <CollectionGrid
      :first="50"
      class="pt-2"
    />
  </UContainer>
</template>
