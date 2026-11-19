<script setup lang="ts">
import type { HomeSlide } from '~/components/home/Hero.vue'

const { shopify: { shopName } } = useAppConfig()
const { t } = useI18n()
const localePath = useLocalePath()

// The store's name alone, which is also what link previews show
usePageSeo({
  title: shopName,
  description: () => t('seo.description')
})

const { params: localization } = useLocalization()

const { data } = await useStorefrontData(localizedKey('home'), `#graphql
  query FetchHome($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    # Newest collections first, so a store's latest ones lead the panels
    collections(first: 12, sortKey: ID, reverse: true) {
      nodes {
        ...CollectionFields
        products(first: 1) {
          nodes {
            handle
            title
            options(first: 3) {
              optionValues {
                name
              }
            }
          }
        }
      }
    }
    products(first: 4, sortKey: BEST_SELLING) {
      ...ProductConnectionFields
    }
  }
`, {
  variables: localization,
  transform: data => ({
    // Only collections with an image can fill a slide or a panel
    collections: data.collections.nodes.filter(collection => collection.image),
    bestsellers: flattenConnection(data.products)
  }),
  cache: 'long'
})

type HomeCollection = NonNullable<typeof data.value>['collections'][number]

// The first sentence of a collection description, short enough for a tagline
const tagline = (collection: HomeCollection) => (collection.seo.description || collection.description).split(/(?<=[.!?])\s/)[0]

const ratio = (collection: HomeCollection) => (collection.image?.width ?? 1) / (collection.image?.height ?? 1)

// The widest images suit the full-bleed hero best, the remaining collections fill the panels
const hero = computed(() => [...data.value?.collections ?? []].sort((a, b) => ratio(b) - ratio(a)).slice(0, 4))
const panels = computed(() => (data.value?.collections ?? []).filter(collection => !hero.value.includes(collection)).slice(0, 4))

const slides = computed<HomeSlide[]>(() => {
  const [intro, ...featured] = hero.value

  const slides: HomeSlide[] = [{
    title: t('home.title'),
    text: t('home.hero.text'),
    link: { label: t('home.hero.source'), to: 'https://github.com/nuxt-ui-templates/shop' },
    image: intro?.image ?? undefined,
    primary: { label: t('home.hero.shop'), to: localePath('/collections/all') },
    secondary: { label: t('home.hero.collections'), to: localePath('/collections') }
  }]

  // Each following slide features a collection and its first product
  for (const collection of featured) {
    const product = collection.products.nodes[0]
    const customizable = product?.options.some(option => option.optionValues.length > 1)

    slides.push({
      title: collection.title,
      text: tagline(collection),
      image: collection.image ?? undefined,
      primary: { label: t('home.collection.shop', { collection: collection.title }), to: localePath(`/collections/${collection.handle}`) },
      secondary: product
        ? { label: t(customizable ? 'home.hero.customize' : 'home.hero.product', { product: product.title }), to: localePath(`/products/${product.handle}`) }
        : undefined
    })
  }

  return slides
})

// The board shows the panels as two pairs, one on each side of the bestsellers
const pairs = computed(() => [panels.value.slice(0, 2), panels.value.slice(2, 4)])
</script>

<template>
  <div>
    <h1 class="sr-only">
      {{ $t('home.title') }}
    </h1>

    <HomeHero :slides="slides" />

    <div
      v-if="pairs[0]?.length"
      class="grid"
      :class="{ 'md:grid-cols-2': pairs[0].length > 1 }"
    >
      <LazyHomePanel
        v-for="collection in pairs[0]"
        :key="collection.id"
        hydrate-on-visible
        :title="collection.title"
        :text="tagline(collection)"
        :image="collection.image"
        :to="localePath(`/collections/${collection.handle}`)"
        :label="$t('home.collection.shop', { collection: collection.title })"
      />
    </div>

    <UContainer
      v-if="data?.bestsellers.length"
      as="section"
      aria-labelledby="bestsellers"
      class="pt-24 pb-26"
    >
      <div class="mb-12 text-center">
        <h2
          id="bestsellers"
          class="text-4xl font-medium text-highlighted"
        >
          {{ $t('home.products.bestsellers') }}
        </h2>

        <p class="mx-auto mt-2 max-w-130 text-[15px]/[1.6] text-muted">
          {{ $t('home.products.description') }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-6 lg:grid-cols-4">
        <LazyProductCard
          v-for="product in data.bestsellers"
          :key="product.id"
          hydrate-on-visible
          :product="product"
          :quick-add="false"
        />
      </div>

      <div class="mt-12 flex justify-center">
        <UButton
          size="xl"
          :label="$t('home.products.all')"
          :to="localePath('/collections/all')"
          class="w-full max-w-90 md:w-auto md:min-w-60"
        />
      </div>
    </UContainer>

    <div
      v-if="pairs[1]?.length"
      class="grid"
      :class="{ 'md:grid-cols-2': pairs[1].length > 1 }"
    >
      <LazyHomePanel
        v-for="collection in pairs[1]"
        :key="collection.id"
        hydrate-on-visible
        :title="collection.title"
        :text="tagline(collection)"
        :image="collection.image"
        :to="localePath(`/collections/${collection.handle}`)"
        :label="$t('home.collection.shop', { collection: collection.title })"
      />
    </div>
  </div>
</template>
