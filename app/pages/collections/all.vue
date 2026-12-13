<script setup lang="ts">
const { t } = useI18n()

const sortOptions = useSortOptions(COLLECTION_SORTS)

const { dataSearch, products, range, loadingPage, count, pending } = await useListing({
  key: 'all',
  scope: undefined,
  sorts: COLLECTION_SORTS
})

usePageSeo({
  title: () => t('collection.allProducts.title'),
  description: () => t('collection.allProducts.description')
})

const localePath = useLocalePath()
const absolute = useAbsoluteUrl()

useJsonLd('collection', () => ({
  '@type': 'CollectionPage',
  '@id': absolute(localePath('/collections/all')),
  'name': t('collection.allProducts.title'),
  'url': absolute(localePath('/collections/all')),
  'mainEntity': toItemList(products.value, product => absolute(localePath(`/products/${product.handle}`)))
}))
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('collection.allProducts.title')"
      :description="$t('collection.allProducts.description')"
    />

    <CollectionTabs handle="all" />

    <CollectionBrowser
      :data-search="dataSearch"
      :sort-options="sortOptions"
      :count="count"
      :products="products"
    >
      <CollectionProducts
        :products="products"
        :range="range"
        :data-search="dataSearch"
        :pending="pending"
        :loading-page="loadingPage"
      />
    </CollectionBrowser>
  </UContainer>
</template>
