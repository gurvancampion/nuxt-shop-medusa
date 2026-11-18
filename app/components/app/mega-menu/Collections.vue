<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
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

// Collections with an image come first, so the tiles are not empty when a few of them have none
const sorted = computed(() => [...data.value ?? []].sort((a, b) => Number(!!b.image) - Number(!!a.image)))

const tiles = computed(() => sorted.value.slice(0, 6))

const links = computed(() => {
  const base = [
    { label: t('megaMenu.allCollections'), to: props.item.to },
    { label: t('megaMenu.allProducts'), to: localePath('/collections/all') }
  ]

  if (props.item.children.length) return [...base, ...props.item.children]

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

      <ul
        v-if="tiles.length"
        class="grid content-start grid-cols-3 gap-x-8 gap-y-10"
      >
        <AppMegaMenuTile
          v-for="collection in tiles"
          :key="collection.id"
          :to="localePath(`/collections/${collection.handle}`)"
          :title="collection.title"
          :image="collection.image"
          :meta="$t('megaMenu.collection')"
        />
      </ul>
    </div>
  </AppMegaMenuLayout>
</template>
