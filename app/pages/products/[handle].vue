<script setup lang="ts">
import type { ValidProductSelectionResult } from '@shopify/hydrogen'

import { getSelectedProductOptions } from '@shopify/hydrogen'

import { ProductProvider } from '~/utils/product-form'

definePageMeta({
  validate: route => typeof route.params.handle === 'string'
})

const localePath = useLocalePath()
const router = useRouter()
const route = useRoute()

const handle = computed(() => route.params.handle as string)
const selectedOptions = computed(() => getSelectedProductOptions({ searchParams: toSearchParams(route.query) }))

const { params: localization } = useLocalization()

// The selected options are part of the key, like they are of the payload a navigation loads, so a payload that fails
// to load can't leave the data of the previous variant in place
const optionsKey = computed(() => selectedOptions.value.map(({ name, value }) => `${name}=${value}`).join('&'))

const { data: product, error, status } = await useStorefrontData(localizedKey('product', handle, optionsKey), PRODUCT_QUERY, {
  variables: computed(() => productVariables(handle.value, route.query, localization.value)),
  transform: data => data?.product,
  cache: 'long'
})

if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message,
    fatal: true
  })
}

if (!product.value) {
  throw createError({
    status: 404,
    statusText: `${$t('error.notFound')}: ${route.fullPath}`,
    message: $t('error.product'),
    fatal: true
  })
}

const { data: recommended } = await useStorefrontData(localizedKey('product-recommendations', handle), PRODUCT_RECOMMENDATIONS_QUERY, {
  variables: computed(() => productRecommendationsVariables(handle.value, localization.value)),
  cache: 'long'
})

const recommendations = computed(() => recommended.value?.productRecommendations)
const complementary = computed(() => recommended.value?.complementary ?? [])

const variant = computed(() => product.value?.selectedOrFirstAvailableVariant)

usePageSeo({
  title: () => product.value?.seo.title || product.value?.title,
  description: () => product.value?.seo.description || product.value?.description || $t('seo.description'),
  image: () => variant.value?.image?.url ?? flattenConnection(product.value?.media).find(media => media.previewImage)?.previewImage?.url
})

const { data: menu } = await useMenu('main-menu')

const collections = computed(() => product.value?.collections.nodes ?? [])
const types = useCollectionTypes(collections, menu)

// The collection page the visitor came from, read after hydration since the server can't know it
const from = ref<{ handle: string, type?: string }>()

const readReferrer = () => {
  const back = router.options.history.state.back
  const base = localePath('/collections/all').replace(/all$/, '')
  const [collection, type] = typeof back === 'string' && back.startsWith(base)
    ? back.slice(base.length).split(/[?#]/)[0]!.split('/')
    : []

  from.value = collection ? { handle: collection, type } : undefined
}

onMounted(readReferrer)

// Going from one product to another reuses this page, so the referrer is read again
watch(handle, readReferrer, { flush: 'post' })

const titleOf = (handle?: string) => collections.value.find(collection => collection.handle === handle)?.title

// The trail follows the collection the visitor came from when the product belongs to it, otherwise the product's
// department from the main menu, like Men, then its type, like Tops. Stores without such collections link all products.
const breadcrumb = computed(() => {
  const home = { label: $t('home.label'), to: localePath('/') }
  const current = { label: product.value?.title }

  if (from.value && titleOf(from.value.handle)) {
    const base = localePath(`/collections/${from.value.handle}`)
    const type = titleOf(from.value.type)

    return [
      home,
      { label: titleOf(from.value.handle), to: base },
      ...type ? [{ label: type, to: `${base}/${from.value.type}` }] : [],
      current
    ]
  }

  const department = (menu.value ?? []).find(item => item.kind === 'collection' && collections.value.some(collection => collection.handle === item.handle))
  // A product in several types, like sneakers in Accessories and Shoes, gets none rather than an arbitrary one
  const type = types.value.length === 1 ? types.value[0] : undefined

  const trail = [
    home,
    ...department ? [{ label: department.label, to: department.to }] : [],
    ...type
      ? [{
          label: type.title,
          to: department && product.value?.tags.includes(type.handle) ? `${department.to}/${type.handle}` : localePath(`/collections/${type.handle}`)
        }]
      : [],
    current
  ]

  return trail.length > 2 ? trail : [trail[0]!, { label: $t('breadcrumb.products'), to: localePath('/collections/all') }, trail[1]!]
})

// Escape opens the product listing the breadcrumb leads to. When the visitor came from that listing, going back in
// history lands there too and brings back the pages they loaded and their scroll position
const toListing = () => {
  const parent = breadcrumb.value.at(-2)
  const listing = parent && 'to' in parent ? parent.to : localePath('/collections/all')
  const back = router.options.history.state.back

  if (typeof back === 'string' && back.split(/[?#]/)[0] === listing) return router.back()

  return navigateTo(listing)
}

// Open overlays, like the cart, the search or a mega menu panel, close on Escape from a listener that runs after this
// one and ignores a prevented event, which the shortcut prevents. So the shortcut steps aside while one is open,
// checked before any listener sees the key. A held key only acts once
const skipEscape = ref(false)

const checkEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    skipEscape.value = event.repeat || !!document.querySelector('[data-dismissable-layer]:not([data-state="closed"])')
  }
}

onMounted(() => window.addEventListener('keydown', checkEscape, { capture: true }))
onBeforeUnmount(() => window.removeEventListener('keydown', checkEscape, { capture: true }))

defineShortcuts(computed(() => ({ escape: !skipEscape.value && toListing })))

const absolute = useAbsoluteUrl()

// The price and the stock of the variant in the URL, so agents and rich results don't have to read them off the page
useJsonLd('product', () => {
  if (!product.value) return

  const url = absolute(localePath(`/products/${product.value.handle}`))

  return [{
    '@type': 'Product',
    '@id': `${url}#product`,
    'name': product.value.title,
    'description': product.value.description || undefined,
    'url': url,
    'image': flattenConnection(product.value.media).map(media => media.previewImage?.url).filter(Boolean),
    'brand': product.value.vendor ? { '@type': 'Brand', 'name': product.value.vendor } : undefined,
    'category': product.value.productType || undefined,
    'offers': variant.value
      ? {
          '@type': 'Offer',
          'url': absolute(route.fullPath),
          'price': variant.value.price.amount,
          'priceCurrency': variant.value.price.currencyCode,
          'availability': `https://schema.org/${variant.value.availableForSale ? 'InStock' : 'OutOfStock'}`,
          'itemCondition': 'https://schema.org/NewCondition'
        }
      : undefined
  }, toBreadcrumbList(breadcrumb.value, absolute, url)]
})

// The same price and stock for link previews and shopping feeds. `useSeoMeta` has no product keys, so they go through
// `useHead`, and `og:type` replaces the `website` set in `app.vue`
useHead(() => variant.value
  ? {
      meta: [
        { property: 'og:type', content: 'product' },
        { property: 'og:price:amount', content: variant.value.price.amount },
        { property: 'og:price:currency', content: variant.value.price.currencyCode },
        { property: 'og:availability', content: variant.value.availableForSale ? 'instock' : 'oos' },
        { property: 'product:price:amount', content: variant.value.price.amount },
        { property: 'product:price:currency', content: variant.value.price.currencyCode },
        { property: 'product:availability', content: variant.value.availableForSale ? 'in stock' : 'out of stock' }
      ]
    }
  : {})

const info = computed(() => [
  ...product.value?.description ? [{ label: $t('product.description'), slot: 'description' as const, value: 'description' }] : [],
  ...details.value.length ? [{ label: $t('product.details'), slot: 'details' as const, value: 'details' }] : []
])

const details = computed(() => [
  { label: $t('product.vendor'), value: product.value?.vendor },
  { label: $t('product.type'), value: product.value?.productType }
].filter(detail => detail.value))

const select = (result: ValidProductSelectionResult) => router.replace(productSelectionPath(
  localePath(`/products/${result.selectedVariant?.product?.handle ?? handle.value}`),
  result.selectedOptions,
  product.value?.options.map(option => option.name) ?? [],
  route.query
))
</script>

<template>
  <div v-if="product">
    <ProductProvider
      :product="product"
      :on-select="select"
    >
      <!-- The buy panel stays pinned beside the page while the gallery, the details and the recommendations scroll -->
      <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:grid-rows-[auto_auto_1fr]">
        <!-- A row above the photos on smaller screens, laid over the top of the gallery on desktop -->
        <UBreadcrumb
          :items="breadcrumb"
          color="neutral"
          separator-icon="i-lucide-slash"
          class="flex h-14 items-center px-6 lg:z-10 lg:col-start-1 lg:row-start-1 lg:self-start"
          :ui="{ link: 'lg:text-default' }"
        />

        <ProductGallery
          :product="product"
          lightbox
          class="h-105 sm:h-140 lg:col-start-1 lg:row-start-1 lg:h-[calc(100vh-var(--ui-header-height))] lg:min-h-160"
        />

        <aside
          :aria-label="$t('product.configure', { title: product.title })"
          class="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:border-l lg:border-default"
        >
          <!-- Scrolls on its own only when the window is too short for the options, without the bounce that would lift
          the buy bar off the bottom -->
          <div class="lg:sticky lg:top-(--ui-header-height) lg:max-h-[calc(100vh-var(--ui-header-height))] lg:overflow-y-auto lg:overscroll-y-none">
            <ProductConfigurator
              :product="product"
              :query="route.query"
              :loading="status === 'pending'"
              class="lg:min-h-[calc(100vh-var(--ui-header-height))]"
            >
              <ProductComplementary
                :products="complementary"
                class="mt-8"
              />
            </ProductConfigurator>
          </div>
        </aside>

        <!-- Kept in the HTML while collapsed, for search engines and visitors without JavaScript -->
        <UAccordion
          v-if="info.length"
          :items="info"
          type="multiple"
          :unmount-on-hide="false"
          class="mx-auto max-w-170 border-y border-default px-6 lg:col-start-1 lg:row-start-2 lg:mt-16 lg:w-full lg:px-0"
          :ui="{ trigger: 'py-5 text-[15px]', trailingIcon: 'size-4 text-muted', body: 'pb-6' }"
        >
          <template #description-body>
            <p class="text-[15px]/[1.7] text-toned text-pretty">
              {{ product.description }}
            </p>
          </template>

          <template #details-body>
            <dl class="divide-y divide-default text-sm">
              <div
                v-for="detail in details"
                :key="detail.label"
                class="flex justify-between gap-4 py-3 first:pt-0"
              >
                <dt class="text-muted">
                  {{ detail.label }}
                </dt>

                <dd class="text-end">
                  {{ detail.value }}
                </dd>
              </div>
            </dl>
          </template>
        </UAccordion>

        <section
          v-if="recommendations?.length"
          aria-labelledby="product-recommendations"
          class="px-6 py-16 lg:col-start-1 lg:row-start-3 lg:pb-24"
        >
          <h2
            id="product-recommendations"
            class="mb-10 text-center text-4xl font-medium"
          >
            {{ $t('product.recommendations') }}
          </h2>

          <div class="grid grid-cols-2 gap-x-5 gap-y-12 xl:grid-cols-3">
            <LazyProductCard
              v-for="item in recommendations.slice(0, 6)"
              :key="item.id"
              hydrate-on-visible
              :product="item"
              :sizes="PRODUCT_RECOMMENDATION_IMAGE_SIZES"
            />
          </div>
        </section>
      </div>
    </ProductProvider>

    <ShopifyProductView
      v-if="variant"
      :data="{
        products: [{
          id: product.id,
          title: product.title,
          vendor: product.vendor,
          price: variant.price,
          variantId: variant.id,
          variantTitle: variant.title,
          quantity: 1
        }]
      }"
    />
  </div>
</template>
