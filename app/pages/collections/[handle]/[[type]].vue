<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()

const handle = computed(() => route.params.handle as string)
// A type subdivides the collection, like `/collections/men/tops`
const type = computed(() => (route.params.type as string | undefined) || undefined)

const { data: menu } = await useMenu('main-menu')
const { data: catalog, error: catalogError } = await useCatalog()

if (catalogError.value) throw toFatalError(catalogError.value)

// The catalog without its category counts keeps every category, empty ones too: shown, not cached either
if (catalog.value && !catalog.value.counted) skipPageCache()

const sections = useCatalogSections(catalog, menu)

// A collection when one has the handle, else a category, and the type the products are also in, see `resolveListing`
const listing = computed(() => resolveListing(catalog.value, sections.value.types, handle.value, type.value))

if (!listing.value) throw notFound(t('error.collection'))

const entry = computed(() => listing.value?.entry)
const typeEntry = computed(() => listing.value?.type)

const sortOptions = useSortOptions(COLLECTION_SORTS)

// The type filter narrows a listing to one type or more. A page that lists one type already, like Tops or Men's Tops,
// has none: its tabs switch type instead
const listsOneType = computed(() => !!typeEntry.value || sections.value.types.some(entry => entry.id === listing.value?.entry.id))

const { dataSearch, products, range, loadingPage, count, filters, pending } = await useListing({
  key: () => [handle.value, type.value].filter(Boolean).join('/'),
  scope: () => listing.value?.scope,
  sorts: COLLECTION_SORTS,
  types: () => listsOneType.value ? [] : sections.value.types
})

usePageSeo({
  title: () => [typeEntry.value?.title, entry.value?.title].filter(Boolean).join(' | '),
  description: () => entry.value?.description || t('seo.description'),
  image: () => entry.value?.image
})

const localePath = useLocalePath()
const absolute = useAbsoluteUrl()

useJsonLd('collection', () => {
  if (!entry.value) return

  const base = localePath(`/collections/${handle.value}`)
  const url = absolute(type.value ? `${base}/${type.value}` : base)

  return [{
    '@type': 'CollectionPage',
    '@id': url,
    'name': typeEntry.value?.title ?? entry.value.title,
    'description': entry.value.description || undefined,
    'url': url,
    'mainEntity': toItemList(products.value, product => absolute(localePath(`/products/${product.handle}`)))
  }, toBreadcrumbList([
    { label: t('home.label'), to: localePath('/') },
    { label: entry.value.title, to: base },
    ...typeEntry.value ? [{ label: typeEntry.value.title }] : []
  ], absolute, url)]
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="entry?.title"
      :description="entry?.description"
    />

    <CollectionTabs
      :handle="handle"
      :type="type"
    />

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
