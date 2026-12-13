<script setup lang="ts">
import type { HomeSlide } from '~/components/home/Hero.vue'

// A collection or a category on a slide or a panel
interface HomeCover {
  id: string
  title: string
  handle: string
  image: string
  portraitImage?: string
  tagline?: string
  /** Its newest product, offered on its slide */
  product?: { handle: string, title: string, customizable: boolean }
}

const { store: { shopName } } = useAppConfig()
const { t } = useI18n()
const localePath = useLocalePath()
const market = useMarket()

// The store's name alone, which is also what link previews show
usePageSeo({
  title: shopName,
  description: () => t('seo.description')
})

const { data: menu } = await useMenu('main-menu')

// The page is cached for every visitor of a market, so it only reads what the market decides: prices, text and images
const [{ data: catalog, error: catalogError }, { data: featured, error: featuredError }] = await Promise.all([
  useCatalog(),
  useFeaturedProducts()
])

// The hero's first slide and up to three more, then four panels
const COVERS = 8

// How long a cover's product may take, in seconds, see `firstProduct`
const COVER_TIMEOUT = 3

// The collections and categories linked from the main menu, in menu order, then the other collections and the other
// top-level categories that have products. Each needs an image: its own banners, else the thumbnail of its newest product
const { data: home, error: coversError } = await useAsyncData(() => `home-covers-${market.value.code}`, async (nuxtApp) => {
  const client = nuxtApp.$catalog
  const linked = menuCollectionHandles(menu.value).flatMap(handle => findCatalogEntry(catalog.value, handle) ?? [])
  const entries = [...new Set([...linked, ...catalog.value?.collections ?? [], ...(catalog.value?.categories ?? []).filter(isOfferedCategory)])]

  const covers: HomeCover[] = []
  let complete = true

  // A cover's product is a nice-to-have: one that fails to load or doesn't answer in time counts as missing, and its
  // request is aborted. The cover is skipped when it needed the thumbnail and shown without its product otherwise. After
  // a failure the next covers don't ask, so a backend that hangs costs one timeout, not one per round
  const firstProduct = async (entry: CatalogEntry) => {
    if (!complete) return

    return withTimeout(signal => loadFirstProduct(client, entry, 'id,handle,title,thumbnail,options.id,options.values.id', { signal }), COVER_TIMEOUT)
      .catch(() => {
        complete = false

        return undefined
      })
  }

  // An entry without a product to stand in for its missing banner is skipped, so the next one is read
  for (let next = 0; covers.length < COVERS && next < entries.length;) {
    const batch = entries.slice(next, next += COVERS - covers.length)
    const start = covers.length

    // The slides after the first also offer the entry's newest product
    const products = await Promise.all(batch.map((entry, index) => !entry.image || (start + index >= 1 && start + index < 4)
      ? firstProduct(entry)
      : undefined))

    batch.forEach((entry, index) => {
      const product = products[index]
      const { image, portraitImage } = coverImages(entry, product)

      if (!image) return

      covers.push({
        id: entry.id,
        title: entry.title,
        handle: entry.handle,
        image,
        portraitImage,
        // The first sentence of a category description, short enough for a tagline
        tagline: entry.description?.split(/(?<=[.!?])\s/)[0],
        product: product && {
          handle: product.handle,
          title: product.title,
          customizable: !!product.options?.some(option => (option.values?.length ?? 0) > 1)
        }
      })
    })
  }

  // The catalog without its category counts keeps every category, empty ones too: shown, not cached either
  return { covers, complete: complete && !!catalog.value?.counted }
}, {
  getCachedData: keepCachedData
})

// A backend that doesn't answer gives the error page, which the CDN doesn't keep, rather than a home page without its
// catalog or its products for an hour
const error = catalogError.value ?? featuredError.value ?? coversError.value
if (error) throw toFatalError(error)

// A home page missing a cover or the category counts because a request failed is shown, but neither the CDN nor the
// browser keeps it, so the next visit asks again rather than an hour of a page with a hole in it
if (import.meta.server && home.value && !home.value.complete) {
  const response = useRequestEvent()?.node.res

  response?.setHeader('cache-control', 'no-store')
  response?.removeHeader('cdn-cache-control')
}

const covers = computed(() => home.value?.covers)

const slides = computed<HomeSlide[]>(() => {
  const [intro, ...featured] = covers.value?.slice(0, 4) ?? []

  const slides: HomeSlide[] = [{
    title: t('home.title'),
    text: t('home.hero.text'),
    link: { label: t('home.hero.source'), to: 'https://github.com/gurvancampion/nuxt-shop-medusa' },
    image: intro?.image,
    portraitImage: intro?.portraitImage,
    primary: { label: t('home.hero.shop'), to: localePath('/collections/all') }
  }]

  // Each following slide features a collection or a category and its newest product
  for (const { product, ...entry } of featured) {
    slides.push({
      title: entry.title,
      text: entry.tagline,
      image: entry.image,
      portraitImage: entry.portraitImage,
      primary: { label: t('home.collection.shop', { collection: entry.title }), to: localePath(`/collections/${entry.handle}`) },
      secondary: product
        ? { label: t(product.customizable ? 'home.hero.customize' : 'home.hero.product', { product: product.title }), to: localePath(`/products/${product.handle}`) }
        : undefined
    })
  }

  return slides
})

// The board shows the panels as two pairs, one on each side of the products
const panels = computed(() => covers.value?.slice(4) ?? [])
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
        v-for="entry in pairs[0]"
        :key="entry.id"
        hydrate-on-visible
        :wide="pairs[0].length === 1"
        :title="entry.title"
        :text="entry.tagline"
        :image="entry.image"
        :to="localePath(`/collections/${entry.handle}`)"
        :label="$t('home.collection.shop', { collection: entry.title })"
      />
    </div>

    <UContainer
      v-if="featured?.products.length"
      as="section"
      aria-labelledby="featured-products"
      class="pt-24 pb-26"
    >
      <div class="mb-12 text-center">
        <h2
          id="featured-products"
          class="text-4xl font-medium text-highlighted"
        >
          {{ featured.featured ? $t('home.products.featured.title') : $t('home.products.newest.title') }}
        </h2>

        <p class="mx-auto mt-2 max-w-130 text-[15px]/[1.6] text-muted">
          {{ featured.featured ? $t('home.products.featured.description') : $t('home.products.newest.description') }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-6 lg:grid-cols-4">
        <LazyProductCard
          v-for="product in featured.products"
          :key="product.id"
          hydrate-on-visible
          :product="product"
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
        v-for="entry in pairs[1]"
        :key="entry.id"
        hydrate-on-visible
        :wide="pairs[1].length === 1"
        :title="entry.title"
        :text="entry.tagline"
        :image="entry.image"
        :to="localePath(`/collections/${entry.handle}`)"
        :label="$t('home.collection.shop', { collection: entry.title })"
      />
    </div>
  </div>
</template>
