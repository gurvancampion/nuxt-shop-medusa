<script setup lang="ts">
import { getSortByValue, parseCollectionParams } from '@shopify/hydrogen'

const { shopify: { shopName, collection: { perPage } } } = useAppConfig()
const { params: localization } = useLocalization()
const storefront = useStorefront()
const search = useRouteSearch()
const { t } = useI18n()

const { data, error, status } = await useAsyncData(localizedKey('collection', 'all'), async () => {
  const dataSearch = search.value
  const params = new URLSearchParams(dataSearch)
  const { sortKey, reverse } = parseCollectionParams(params)
  const before = params.get('before')
  const sortable = sortKey === 'PRICE' || sortKey === 'TITLE'

  const { data } = await storefront.request(`#graphql
    query FetchAllProducts(
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $sortKey: ProductSortKeys,
      $reverse: Boolean,
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      products(
        first: $first,
        last: $last,
        after: $after,
        before: $before,
        sortKey: $sortKey,
        reverse: $reverse
      ) {
        ...ProductConnectionFields
      }
    }
  `, {
    variables: {
      ...(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined }),
      sortKey: sortable ? sortKey : 'BEST_SELLING',
      reverse: sortable && reverse,
      ...localization.value
    },
    cache: 'long'
  })

  return {
    dataSearch,
    products: data?.products
  }
}, {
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

useSeoMeta({
  title: `${t('collection.allProducts.title')} | ${shopName}`,
  description: t('collection.allProducts.description')
})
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
