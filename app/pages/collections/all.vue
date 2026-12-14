<script setup lang="ts">
const { t } = useI18n()

const sortOptions = useSortOptions(COLLECTION_SORTS)

// The types of the type filter, like the tabs. Without the catalog the page still lists every product, with no type
// filter, and isn't cached, see `CollectionTabs`
const { data: menu } = await useMenu('main-menu')
const { data: catalog } = await useCatalog()

const sections = useCatalogSections(catalog, menu)

const { dataSearch, products, range, loadingPage, count, filters, pending } = await useListing({
  key: 'all',
  scope: undefined,
  sorts: COLLECTION_SORTS,
  types: () => sections.value.types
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
      :filters="filters"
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
