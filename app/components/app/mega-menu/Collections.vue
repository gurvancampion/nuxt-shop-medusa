<script lang="ts">
import type { NuxtApp } from '#app'
import type { Market } from '#shared/types/market'

// The panel of the collection list: the collections and the types, six as tiles and the others as links. Departments
// already have their own menu item

interface CollectionTile {
  id: string
  handle: string
  title: string
  image?: string
}

const TILES = 6

const panelKey = (market: Market) => `mega-menu-collections-${market.code}`

// Runs in the app's context, in `prefetch` and in the panel. The app's context and config are read before the first
// `await`, which loses it
const loadPanel = (menu: MenuItem[], market: Market, nuxtApp: NuxtApp = useNuxtApp()) => {
  const { store } = useAppConfig()

  return loadOnce(panelKey(market), async (): Promise<CollectionTile[]> => {
    const catalog = await fetchCatalog(market, nuxtApp)
    const { types } = catalogSections(catalog, menu, store.collection.hidden)

    // In the order of the item's sub-items, then the ones with a banner of their own, so the tiles show them first
    const entries = sortByMenu([...catalog.collections, ...types], menu)
      .filter(entry => !store.collection.hidden.includes(entry.handle))
      .sort((a, b) => Number(!!b.image) - Number(!!a.image))

    // A tile without a banner shows the thumbnail of its newest product
    const products = await Promise.all(entries.slice(0, TILES).map(entry => entry.image ? undefined : loadFirstProduct(nuxtApp.$catalog, entry)))

    return entries.map((entry, index) => ({
      id: entry.id,
      handle: entry.handle,
      title: entry.title,
      image: coverImages(entry, products[index]).image
    }))
  }, nuxtApp)
}

export const prefetch: MegaMenuPrefetch = (_item, { menu, market }) =>
  prefetchPanelData(panelKey(market), () => loadPanel(menu, market))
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

const { data } = useAsyncData(() => panelKey(market.value), nuxtApp => loadPanel(props.menu, market.value, nuxtApp), {
  lazy: true,
  getCachedData: keepCachedData
})

const tiles = computed(() => data.value?.slice(0, TILES) ?? [])

const wide = computed(() => tiles.value.length % 3 !== 0 && tiles.value.length % 2 === 0)

const links = computed(() => {
  const base = [{ label: t('megaMenu.allProducts'), to: localePath('/collections/all') }]

  // Sub-items shown as tiles are not repeated
  if (props.item.children.length) {
    return [...base, ...props.item.children
      .filter(child => !tiles.value.some(collection => child.kind === 'collection' && collection.handle === child.handle))
      .map(({ label, to }) => ({ label, to }))]
  }

  return [...base, ...(data.value?.slice(TILES) ?? []).map(collection => ({
    label: collection.title,
    to: localePath(`/collections/${collection.handle}`)
  }))]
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

      <!-- 2 or 4 collections fill two columns with wide tiles as tall as the skeleton's -->
      <ul
        v-if="tiles.length"
        class="@container grid content-start gap-x-8 gap-y-10"
        :class="wide ? 'grid-cols-2' : 'grid-cols-3'"
      >
        <AppMegaMenuTile
          v-for="collection in tiles"
          :key="collection.id"
          :to="localePath(`/collections/${collection.handle}`)"
          :title="collection.title"
          :image="collection.image"
          :meta="$t('megaMenu.collection')"
          :wide="wide"
        />
      </ul>
    </div>
  </AppMegaMenuLayout>
</template>
