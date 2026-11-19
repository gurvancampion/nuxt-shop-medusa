<script setup lang="ts">
import { getSortByValue } from '@shopify/hydrogen'

const { shopify: { collection: { perPage } } } = useAppConfig()
const { params: localization } = useLocalization()
const storefront = useStorefront()
const search = useRouteSearch()
const { t } = useI18n()

const { data, error, status } = await useAsyncData(localizedKey('collection', 'all'), () => loadAllProducts(storefront, {
  search: search.value,
  perPage,
  localization: localization.value
}), {
  watch: [search]
})

if (error.value) throw toQueryError(error.value)

// Filter, sort and pagination refetch on the client after setup, so their errors need to reach the error page too
watch(error, (value) => {
  if (value) showError(toQueryError(value))
})

const products = computed(() => flattenConnection(data.value?.products))

const count = computed(() => data.value && getResultCount({
  dataSearch: data.value.dataSearch,
  pageInfo: data.value.products?.pageInfo,
  length: products.value.length
}))

const defaultSort = getSortByValue('BEST_SELLING', false)

const sortOptions = computed(() => [
  { label: t('sort.bestSelling'), value: defaultSort },
  { label: t('sort.titleAscending'), value: getSortByValue('TITLE', false) },
  { label: t('sort.titleDescending'), value: getSortByValue('TITLE', true) },
  { label: t('sort.priceAscending'), value: getSortByValue('PRICE', false) },
  { label: t('sort.priceDescending'), value: getSortByValue('PRICE', true) }
])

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
      v-if="data"
      handle="all"
      :data-search="data.dataSearch"
      :filters="[]"
      :sort-options="sortOptions"
      :default-sort="defaultSort"
      :count="count"
    >
      <CollectionProducts
        :products="products"
        :page-info="data.products?.pageInfo"
        :pending="status === 'pending'"
      />
    </CollectionBrowser>
  </UContainer>
</template>
