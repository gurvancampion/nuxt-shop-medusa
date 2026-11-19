<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
  menu: MenuItem[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const { params: localization } = useLocalization()

const { data } = useStorefrontData(localizedKey('mega-menu', 'collections'), `#graphql
  query MegaMenuCollections($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collections(first: 12) {
      nodes {
        id
        handle
        title
        image {
          ...ImageFields
        }
      }
    }
  }
`, {
  variables: localization,
  transform: data => data?.collections.nodes ?? [],
  lazy: true,
  getCachedData: keepCachedData,
  cache: 'long'
})

// Departments already have their own menu item and hidden collections only merchandise the home page
const types = useCollectionTypes(data, () => props.menu)

// Collections with an image come first, so the tiles are not empty when a few of them have none
const sorted = computed(() => sortByMenu(types.value, props.menu).sort((a, b) => Number(!!b.image) - Number(!!a.image)))

const tiles = computed(() => sorted.value.slice(0, 6))

const wide = computed(() => tiles.value.length % 3 !== 0 && tiles.value.length % 2 === 0)

const links = computed(() => {
  const base = [{ label: t('megaMenu.allProducts'), to: localePath('/collections/all') }]

  // Sub-items shown as tiles are not repeated
  if (props.item.children.length) {
    return [...base, ...props.item.children
      .filter(child => !tiles.value.some(collection => child.kind === 'collection' && collection.handle === child.handle))
      .map(({ label, to }) => ({ label, to }))]
  }

  return [...base, ...sorted.value.slice(6).map(collection => ({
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
