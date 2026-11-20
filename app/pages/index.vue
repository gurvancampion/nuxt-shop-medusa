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
        # A portrait version of the collection image for the hero on portrait screens, see the README
        portraitImage: metafield(namespace: "custom", key: "portrait_image") {
          reference {
            ... on MediaImage {
              image {
                ...ImageFields
              }
            }
          }
        }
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
  // The payload only keeps what the slides and panels show, not every option value of each collection's first product
  transform: (data) => {
    // Only collections with an image can fill a slide or a panel
    const collections = data.collections.nodes.flatMap(({ products, portraitImage, ...collection }) => {
      if (!collection.image) return []

      const product = products.nodes[0]

      return [{
        id: collection.id,
        title: collection.title,
        handle: collection.handle,
        image: collection.image,
        portraitImage: portraitImage?.reference && 'image' in portraitImage.reference ? portraitImage.reference.image ?? undefined : undefined,
        // The first sentence of a collection description, short enough for a tagline
        tagline: (collection.seo.description || collection.description).split(/(?<=[.!?])\s/)[0],
        product: product && {
          handle: product.handle,
          title: product.title,
          customizable: product.options.some(option => option.optionValues.length > 1)
        }
      }]
    })

    const ratio = (collection: typeof collections[number]) => (collection.image.width ?? 1) / (collection.image.height ?? 1)

    // The widest images suit the full-bleed hero best, the remaining collections fill the panels
    const hero = [...collections].sort((a, b) => ratio(b) - ratio(a)).slice(0, 4)

    return {
      hero,
      panels: collections.filter(collection => !hero.includes(collection)).slice(0, 4),
      bestsellers: flattenConnection(data.products)
    }
  },
  cache: 'long'
})

const slides = computed<HomeSlide[]>(() => {
  const [intro, ...featured] = data.value?.hero ?? []

  const slides: HomeSlide[] = [{
    title: t('home.title'),
    text: t('home.hero.text'),
    link: { label: t('home.hero.source'), to: 'https://github.com/nuxt-ui-templates/shop' },
    image: intro?.image ?? undefined,
    portraitImage: intro?.portraitImage,
    primary: { label: t('home.hero.shop'), to: localePath('/collections/all') }
  }]

  // Each following slide features a collection and its first product
  for (const { product, ...collection } of featured) {
    slides.push({
      title: collection.title,
      text: collection.tagline,
      image: collection.image,
      portraitImage: collection.portraitImage,
      primary: { label: t('home.collection.shop', { collection: collection.title }), to: localePath(`/collections/${collection.handle}`) },
      secondary: product
        ? { label: t(product.customizable ? 'home.hero.customize' : 'home.hero.product', { product: product.title }), to: localePath(`/products/${product.handle}`) }
        : undefined
    })
  }

  return slides
})

// The board shows the panels as two pairs, one on each side of the bestsellers
const pairs = computed(() => [data.value?.panels.slice(0, 2), data.value?.panels.slice(2, 4)])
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
        :wide="pairs[0].length === 1"
        :title="collection.title"
        :text="collection.tagline"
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
        :wide="pairs[1].length === 1"
        :title="collection.title"
        :text="collection.tagline"
        :image="collection.image"
        :to="localePath(`/collections/${collection.handle}`)"
        :label="$t('home.collection.shop', { collection: collection.title })"
      />
    </div>
  </div>
</template>
