<script lang="ts">
import type { NuxtApp } from '#app'
import type { Market } from '#shared/types/market'

// The panel of a collection, a category or every product: its newest products, and links to its types

interface ProductsPanel {
  /** The collection's or the category's own title, translated */
  title?: string
  /** Whether the item is a department, whose types link to `/collections/<department>/<type>` */
  department: boolean
  products: ProductCard[]
  types: { handle: string, title: string }[]
}

const panelKey = (item: MenuItem, market: Market) => `mega-menu-products-${market.code}-${item.handle ?? 'all'}`

// Runs in the app's context, in `prefetch` and in the panel. The app's context and config are read before the first
// `await`, which loses it
const loadPanel = (item: MenuItem, menu: MenuItem[], market: Market, nuxtApp: NuxtApp = useNuxtApp()) => {
  const { store } = useAppConfig()

  return loadOnce(panelKey(item, market), async (): Promise<ProductsPanel> => {
    const client = nuxtApp.$catalog
    const catalog = await fetchCatalog(market, nuxtApp)
    const entry = item.kind === 'collection' ? findCatalogEntry(catalog, item.handle) : undefined

    // A collection or category the store doesn't have shows no product rather than every product
    if (!hasBackend(nuxtApp) || (item.kind === 'collection' && !entry)) return { department: false, products: [], types: [] }

    const { departments, types } = catalogSections(catalog, menu, store.collection.hidden)

    // A department without sub-items in the menu links to the types it has products in, read from the search index
    const department = entry && !item.children.length ? departments.find(department => department.id === entry.id) : undefined

    const [products, offered] = await Promise.all([
      loadProductCards(client, market, { ...entry && catalogEntryFilter(entry), limit: 6 }),
      department
        ? loadDepartmentTypes(client, department, types, catalog).catch(() => [])
        : types.filter(type => type.handle !== item.handle)
    ])

    return {
      title: entry?.title,
      department: !!department,
      products,
      types: offered.map(({ handle, title }) => ({ handle, title }))
    }
  }, nuxtApp)
}

export const prefetch: MegaMenuPrefetch = (item, { menu, market }) =>
  prefetchPanelData(panelKey(item, market), () => loadPanel(item, menu, market))
</script>

<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, to tell departments from types */
  menu: MenuItem[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const market = useMarket()

const all = computed(() => props.item.kind === 'products')

const { data } = useAsyncData(() => panelKey(props.item, market.value), nuxtApp => loadPanel(props.item, props.menu, market.value, nuxtApp), {
  lazy: true,
  getCachedData: keepCachedData
})

const wide = computed(() => !!data.value?.products.length && data.value.products.length % 3 !== 0 && data.value.products.length % 2 === 0)

const links = computed(() => {
  const title = data.value?.title ?? props.item.label
  const shopAll = { label: all.value ? t('megaMenu.allProducts') : t('megaMenu.shopAll', { title }), to: props.item.to }

  if (props.item.children.length) return [shopAll, ...props.item.children.map(({ label, to }) => ({ label, to }))]

  // A department links to its sub-items, like Men's Tops, other items to every type
  const types = (data.value?.types ?? []).map(type => ({
    label: type.title,
    to: data.value?.department
      ? `${localePath(`/collections/${props.item.handle}`)}/${type.handle}`
      : localePath(`/collections/${type.handle}`)
  }))

  return [shopAll, ...types.slice(0, 6)]
})
</script>

<template>
  <AppMegaMenuLayout
    :label="props.item.label"
    :links="links"
  >
    <!-- The skeleton stays as an invisible sizer under the tiles, so the panel keeps its height whatever the count -->
    <div class="grid *:[grid-area:1/1]">
      <AppMegaMenuSkeleton :class="{ 'invisible *:*:animate-none': data }" />

      <!-- 2 or 4 products fill two columns with wide tiles as tall as the skeleton's -->
      <ul
        v-if="data?.products.length"
        class="@container grid content-start gap-x-8 gap-y-10"
        :class="wide ? 'grid-cols-2' : 'grid-cols-3'"
      >
        <AppMegaMenuTile
          v-for="product in data.products"
          :key="product.id"
          :to="localePath(`/products/${product.handle}`)"
          :title="product.title"
          :image="product.image"
          :hover-image="product.hoverImage"
          :wide="wide"
          contain
        >
          <template #meta>
            <span v-if="product.availability === 'unavailable'">
              {{ $t('product.unavailable') }}
            </span>

            <span
              v-else-if="product.availability === 'sold-out'"
              class="flex flex-wrap justify-center gap-x-2"
            >
              {{ $t('product.soldOut') }}
              <ProductPrice
                v-if="product.price"
                :price="product.price"
                :from="product.priceRange"
              />
            </span>

            <ProductPrice
              v-else-if="product.price"
              :price="product.price"
              :from="product.priceRange"
            />
          </template>
        </AppMegaMenuTile>
      </ul>
    </div>
  </AppMegaMenuLayout>
</template>
