<script setup lang="ts">
import type { ProductFilter } from '#shopify/storefront'

import { getSortByValue, parseCollectionParams } from '@shopify/hydrogen'

definePageMeta({
  validate: route => typeof route.params.handle === 'string' && ['string', 'undefined'].includes(typeof route.params.type)
})

const { shopify: { shopName, collection: { perPage } } } = useAppConfig()
const { params: localization } = useLocalization()
const storefront = useStorefront()
const search = useRouteSearch()
const route = useRoute()
const { t } = useI18n()

const handle = computed(() => route.params.handle as string)
// A type subdivides the collection, like `/collections/men/tops`
const type = computed(() => (route.params.type as string | undefined) || undefined)

const { data: menu } = await useMenu('main-menu')
const { data: storeCollections } = await useStoreCollections()

const types = useCollectionTypes(storeCollections, menu)
const typeCollection = computed(() => type.value ? types.value.find(item => item.handle === type.value) : undefined)

if (type.value && (!typeCollection.value || type.value === handle.value)) {
  throw createError({
    status: 404,
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.collection'),
    fatal: true
  })
}

const { data, error, status } = await useAsyncData(localizedKey('collection', handle, type), async () => {
  const dataSearch = search.value
  const params = new URLSearchParams(dataSearch)
  const { filters, sortKey, reverse } = parseCollectionParams(params)
  const before = params.get('before')

  const fetchPage = (page: { first?: number, last?: number, after?: string, before?: string }) => storefront.request(`#graphql
    query FetchCollection(
      $handle: String!,
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $sortKey: ProductCollectionSortKeys,
      $reverse: Boolean,
      $filters: [ProductFilter!],
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      localization {
        country {
          currency {
            isoCode
          }
        }
      }
      collection(handle: $handle) {
        ...CollectionFields
        products(
          first: $first,
          last: $last,
          after: $after,
          before: $before,
          sortKey: $sortKey,
          reverse: $reverse,
          filters: $filters
        ) {
          ...ProductConnectionFields
          edges {
            node {
              tags
            }
          }
          filters {
            ...FilterFields
          }
        }
      }
    }
  `, {
    variables: {
      handle: handle.value,
      ...page,
      sortKey,
      reverse,
      filters: [...filters as ProductFilter[], ...(type.value ? [{ tag: type.value }] : [])],
      ...localization.value
    },
    cache: 'long'
  })

  let { data } = await fetchPage(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined })

  // Stores without a tag filter in Search & Discovery, like mock.shop, ignore the type and return the whole collection.
  // A type is then picked from up to 250 products at once, so the count and the pages match what is shown.
  let clientFiltered = false

  if (type.value && data?.collection && !data.collection.products.filters.some(filter => filter.id === 'filter.p.tag')) {
    ;({ data } = await fetchPage({ first: 250 }))
    clientFiltered = true
  }

  const collection = data?.collection

  if (collection && clientFiltered) {
    collection.products.edges = collection.products.edges.filter(({ node }) => node.tags.includes(type.value!))
    collection.products.pageInfo = { ...collection.products.pageInfo, hasNextPage: false, hasPreviousPage: false }
  }

  return {
    dataSearch,
    currencyCode: data?.localization.country.currency.isoCode,
    collection,
    clientFiltered
  }
}, {
  watch: [search]
})

if (error.value) throw toQueryError(error.value)

// Filter, sort and pagination refetch on the client after setup, so their errors need to reach the error page too
watch(error, (value) => {
  if (value) showError(toQueryError(value))
})

if (!data.value?.collection) {
  throw createError({
    status: 404,
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.collection'),
    fatal: true
  })
}

const collection = computed(() => data.value?.collection)
const products = computed(() => flattenConnection(collection.value?.products))

const count = computed(() => data.value && getResultCount({
  dataSearch: data.value.dataSearch,
  // Filter counts describe the whole collection when the type was picked out here
  filters: data.value.clientFiltered ? undefined : collection.value?.products.filters,
  pageInfo: collection.value?.products.pageInfo,
  length: products.value.length
}))

const defaultSort = getSortByValue('COLLECTION_DEFAULT', false)

const sortOptions = computed(() => [
  { label: t('sort.featured'), value: defaultSort },
  { label: t('sort.bestSelling'), value: getSortByValue('BEST_SELLING', false) },
  { label: t('sort.titleAscending'), value: getSortByValue('TITLE', false) },
  { label: t('sort.titleDescending'), value: getSortByValue('TITLE', true) },
  { label: t('sort.priceAscending'), value: getSortByValue('PRICE', false) },
  { label: t('sort.priceDescending'), value: getSortByValue('PRICE', true) },
  { label: t('sort.createdAscending'), value: getSortByValue('CREATED', false) },
  { label: t('sort.createdDescending'), value: getSortByValue('CREATED', true) }
])

useSeoMeta({
  title: () => [typeCollection.value?.title, collection.value?.seo?.title ?? collection.value?.title, shopName].filter(Boolean).join(' | '),
  description: () => collection.value?.seo?.description ?? collection.value?.description ?? t('seo.description')
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="collection?.title"
      :description="collection?.description"
    />

    <CollectionTabs
      :handle="handle"
      :type="type"
    />

    <CollectionBrowser
      v-if="data && collection"
      :handle="handle"
      :data-search="data.dataSearch"
      :filters="collection.products.filters"
      :currency-code="data.currencyCode"
      :sort-options="sortOptions"
      :default-sort="defaultSort"
      :count="count"
    >
      <CollectionProducts
        :products="products"
        :page-info="collection.products.pageInfo"
        :pending="status === 'pending'"
      />
    </CollectionBrowser>

    <ShopifyCollectionView
      v-if="collection"
      :data="{ collection: { id: collection.id, handle } }"
    />
  </UContainer>
</template>
