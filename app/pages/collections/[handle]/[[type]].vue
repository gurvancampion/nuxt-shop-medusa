<script setup lang="ts">
import { getSortByValue } from '@shopify/hydrogen'

definePageMeta({
  validate: route => typeof route.params.handle === 'string' && ['string', 'undefined'].includes(typeof route.params.type)
})

const { shopify: { collection: { perPage } } } = useAppConfig()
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

const key = localizedKey('collection', handle, type)

// The URL search is part of the key, like it is of the payload a navigation loads, so a payload that fails to load
// can't leave the data of the previous URL in place
const { data, error, status } = await useAsyncData(localizedKey('collection', handle, type, search), () => loadCollection(storefront, {
  handle: handle.value,
  type: type.value,
  search: search.value,
  perPage,
  localization: localization.value
}))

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

const { nodes: products, pageInfo, loading: loadingPage } = useLoadMore({
  scope: key,
  search: () => data.value?.dataSearch,
  nodes: () => flattenConnection(collection.value?.products),
  pageInfo: () => collection.value?.products.pageInfo
})

const count = computed(() => data.value && getResultCount({
  dataSearch: data.value.dataSearch,
  // Filter counts describe the whole collection when the type was picked out here
  filters: data.value.clientFiltered ? undefined : collection.value?.products.filters,
  pageInfo: pageInfo.value,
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

usePageSeo({
  title: () => [typeCollection.value?.title, collection.value?.seo?.title || collection.value?.title].filter(Boolean).join(' | '),
  description: () => collection.value?.seo?.description || collection.value?.description || t('seo.description'),
  image: () => collection.value?.image?.url
})

const localePath = useLocalePath()
const absolute = useAbsoluteUrl()

useJsonLd('collection', () => {
  if (!collection.value) return

  const base = localePath(`/collections/${handle.value}`)
  const url = absolute(type.value ? `${base}/${type.value}` : base)

  return [{
    '@type': 'CollectionPage',
    '@id': url,
    'name': typeCollection.value?.title ?? collection.value.title,
    'description': collection.value.description || undefined,
    'url': url,
    'mainEntity': toItemList(products.value, product => absolute(localePath(`/products/${product.handle}`)))
  }, toBreadcrumbList([
    { label: t('home.label'), to: localePath('/') },
    { label: collection.value.title, to: base },
    ...typeCollection.value ? [{ label: typeCollection.value.title }] : []
  ], absolute, url)]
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
      :products="products"
    >
      <CollectionProducts
        :products="products"
        :page-info="pageInfo"
        :pending="status === 'pending'"
        :loading-page="loadingPage"
      />
    </CollectionBrowser>

    <ShopifyCollectionView
      v-if="collection"
      :data="{ collection: { id: collection.id, handle } }"
    />
  </UContainer>
</template>
