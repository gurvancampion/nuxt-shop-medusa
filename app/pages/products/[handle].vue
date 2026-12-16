<script setup lang="ts">
const localePath = useLocalePath()
const router = useRouter()
const route = useRoute()
const market = useMarket()
const { t } = useI18n()
const { store } = useAppConfig()

const handle = computed(() => route.params.handle as string)

// How long the products next to this one may take, in seconds, see `related`
const RELATED_TIMEOUT = 3

// The product in the page's market, its description rendered on the server, see `renderUntrustedMarkdown`. The page is
// cached for every visitor of a market, so it only reads what the market decides: prices, stock, text and images. Every
// variant comes with it, so choosing options requests nothing
const { data: product, error } = await useAsyncData(() => `product-${market.value.code}-${handle.value}`, async (nuxtApp) => {
  if (!hasBackend(nuxtApp)) return null

  const found = await withTimeout(signal => loadProduct(nuxtApp.$catalog, market.value, handle.value, { signal }), CATALOG_TIMEOUT)

  if (!found) return null

  const { description, ...rest } = found

  // A navigation reads the page's payload, which the server rendered, so this chunk only loads in the browser in
  // development or when the payload couldn't be read
  const { renderUntrustedMarkdown } = await import('#shared/markdown')

  return { ...rest, description: description ? await renderUntrustedMarkdown(description) : undefined }
})

// A backend that doesn't answer gives the error page, which the CDN doesn't keep, and an unknown handle a 404
if (error.value) throw toFatalError(error.value)

if (!product.value) throw notFound(t('error.product'))

const { data: menu } = await useMenu('main-menu')

// Its department, like Men, and its types, like Tops, from its categories, see `productSections`
const sections = computed(() => productSections({ categories: product.value?.categories ?? [] }, menu.value, store.collection.hidden))

// Other products of its collection and of its types. They're a nice-to-have: a request that fails or doesn't answer in
// time leaves them out, and the page is then sent without being cached, so the next visit asks again
const { data: related } = await useAsyncData(() => `product-related-${market.value.code}-${handle.value}`, async (nuxtApp) => {
  const current = product.value

  if (!current) return { collection: [], types: [], complete: true }

  return withTimeout(signal => loadRelatedProducts(nuxtApp.$catalog, market.value, current, sections.value.types, { signal }), RELATED_TIMEOUT)
    .then(rows => ({ ...rows, complete: true }), () => ({ collection: [], types: [], complete: false }))
})

if (import.meta.server && related.value && !related.value.complete) {
  const response = useRequestEvent()?.node.res

  response?.setHeader('cache-control', 'no-store')
  response?.removeHeader('cdn-cache-control')
}

const productPath = computed(() => localePath(`/products/${handle.value}`))

// The URL of a choice of options, like `/products/hoodie?Size=M&Color=Black`, see `productSelectionPath`
const choicePath = (selectedOptions: SelectedOption[]) => productSelectionPath(productPath.value, selectedOptions, route.query)

// Choosing options updates the page at once and puts the choice in the URL, which the shopper can share. The URL then
// leads the choice: opening it, or going back to it, selects its variant
let replacing = 0

const form = createProductForm(product, {
  onSelect(_variant, selectedOptions) {
    replacing++
    router.replace(choicePath(selectedOptions)).finally(() => replacing--)
  }
})

provideProductForm(form)

watch(() => route.fullPath, () => {
  // A replace of our own leaves the URL on the choice already made, even when a later one overtakes it
  if (!replacing) form.reset(route.query)
}, { immediate: true })

watch(product, () => form.reset(route.query))

const variant = computed(() => form.selectedVariant.value)

// The URL of the chosen variant, without the parameters that aren't options
const variantPath = computed(() => form.chosen.value ? productSelectionPath(productPath.value, form.selectedOptions.value) : productPath.value)

const variantImage = computed(() => {
  const id = form.chosen.value ? variant.value?.images[0] : undefined

  return product.value?.images.find(image => image.id === id)?.url ?? product.value?.thumbnail
})

usePageSeo({
  title: () => product.value?.title,
  description: () => product.value?.description?.text || t('seo.description'),
  image: variantImage
})

// The collection page the visitor came from, read after hydration since the server can't know it. Only when the page
// was opened in the browser: a page the server rendered, like a direct load or a reload, keeps the default trail
const navigated = import.meta.client && !useNuxtApp().isHydrating
const from = ref<{ handle: string, type?: string }>()

const readReferrer = () => {
  const back = router.options.history.state.back
  const base = localePath('/collections/all').replace(/all$/, '')
  const [collection, type] = typeof back === 'string' && back.startsWith(base)
    ? back.slice(base.length).split(/[?#]/)[0]!.split('/')
    : []

  from.value = collection ? { handle: collection, type } : undefined
}

onMounted(() => {
  if (navigated) readReferrer()
})

// Going from one product to another reuses this page, so the referrer is read again
watch(handle, readReferrer, { flush: 'post' })

// The title of the product's collection or of one of its categories, which `/collections/<handle>` shows
const titleOf = (handle?: string) => handle
  ? (product.value?.collection?.handle === handle ? product.value.collection.title : product.value?.categories.find(category => category.handle === handle)?.title)
  : undefined

// The trail follows the listing the visitor came from: all products, or a collection or a category the product is in,
// with one of its types under it. Otherwise the product's department from the main menu, like Men, then its type, like
// Tops. Products without either link all products
const breadcrumb = computed(() => {
  const home = { label: t('home.label'), to: localePath('/') }
  const current = { label: product.value?.title }
  const all = { label: t('breadcrumb.products'), to: localePath('/collections/all') }

  if (from.value?.handle === 'all' && !from.value.type) return [home, all, current]

  // Only a type the listing pages show under the handle, not another handle of the product's, like its collection
  const fromType = from.value?.type ? sections.value.types.find(type => type.handle === from.value?.type && type.handle !== from.value?.handle) : undefined

  if (from.value && titleOf(from.value.handle) && (!from.value.type || fromType)) {
    const base = localePath(`/collections/${from.value.handle}`)

    return [
      home,
      { label: titleOf(from.value.handle), to: base },
      ...fromType ? [{ label: fromType.title, to: `${base}/${fromType.handle}` }] : [],
      current
    ]
  }

  const { department: category, types } = sections.value
  const department = category && (menu.value ?? []).find(item => item.kind === 'collection' && item.handle === category.handle)
  // A product in several types, like a hoodie in Tops and Outerwear, gets none rather than an arbitrary one
  const type = types.length === 1 ? types[0] : undefined

  const trail = [
    home,
    ...department ? [{ label: department.label, to: department.to }] : [],
    ...type
      ? [{
          label: type.title,
          to: department ? `${department.to}/${type.handle}` : localePath(`/collections/${type.handle}`)
        }]
      : [],
    current
  ]

  return trail.length > 2 ? trail : [trail[0]!, all, trail[1]!]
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

// A price as structured data and link previews write it, like `45.00`
const amount = (price: ProductPrice) => price.amount.toFixed(currencyDigits(price.currencyCode))

// The price and the stock of the variant in the URL, so agents and rich results don't have to read them off the page.
// A variant without a price in the market has no offer. Medusa has no brand
useJsonLd('product', () => {
  if (!product.value) return

  const url = absolute(productPath.value)
  const price = variant.value?.price

  return [{
    '@type': 'Product',
    '@id': `${url}#product`,
    'name': product.value.title,
    'description': product.value.description?.text || undefined,
    'url': url,
    'image': product.value.images.map(image => image.url),
    'category': sections.value.types.map(type => type.title).join(', ') || undefined,
    'offers': price
      ? {
          '@type': 'Offer',
          'url': absolute(variantPath.value),
          'price': amount(price),
          'priceCurrency': price.currencyCode.toUpperCase(),
          'availability': `https://schema.org/${variant.value?.inStock ? 'InStock' : 'OutOfStock'}`,
          'itemCondition': 'https://schema.org/NewCondition'
        }
      : undefined
  }, toBreadcrumbList(breadcrumb.value, absolute, url)]
})

// The same price and stock for link previews and shopping feeds. `useSeoMeta` has no product keys, so they go through
// `useHead`, and `og:type` replaces the `website` set in `app.vue`
useHead(() => {
  const price = variant.value?.price

  if (!price) return {}

  const inStock = !!variant.value?.inStock

  return {
    meta: [
      { property: 'og:type', content: 'product' },
      { property: 'og:price:amount', content: amount(price) },
      { property: 'og:price:currency', content: price.currencyCode.toUpperCase() },
      { property: 'og:availability', content: inStock ? 'instock' : 'oos' },
      { property: 'product:price:amount', content: amount(price) },
      { property: 'product:price:currency', content: price.currencyCode.toUpperCase() },
      { property: 'product:availability', content: inStock ? 'in stock' : 'out of stock' }
    ]
  }
})

// Medusa has no vendor: the details are the product's types and its material
const details = computed(() => [
  { label: t('product.type'), value: sections.value.types.map(type => type.title).join(', ') },
  { label: t('product.material'), value: product.value?.material }
].filter(detail => detail.value))

const info = computed(() => [
  ...product.value?.description?.html ? [{ label: t('product.description'), slot: 'description' as const, value: 'description' }] : [],
  ...details.value.length ? [{ label: t('product.details'), slot: 'details' as const, value: 'details' }] : []
])
</script>

<template>
  <div v-if="product">
    <!-- The buy panel stays pinned beside the page while the gallery, the details and the recommendations scroll -->
    <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:grid-rows-[auto_auto_1fr]">
      <!-- A row above the photos on smaller screens, laid over the top of the gallery on desktop. A trail longer than a
      phone's width wraps onto a second line, every label whole, rather than shortening its labels or widening the page:
      the product starts the next line, cut only within a word longer than the screen -->
      <UBreadcrumb
        :items="breadcrumb"
        color="neutral"
        separator-icon="i-lucide-slash"
        class="flex min-h-14 items-center px-6 py-3 lg:z-10 lg:col-start-1 lg:row-start-1 lg:self-start"
        :ui="{ list: 'min-w-0 flex-wrap gap-y-1', link: 'lg:text-default', linkLabel: 'overflow-visible whitespace-normal wrap-break-word' }"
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
            :to="choicePath"
            class="lg:min-h-[calc(100vh-var(--ui-header-height))]"
          >
            <ProductComplementary
              :products="related?.collection ?? []"
              :collection="product.collection?.title"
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
          <!-- eslint-disable vue/no-v-html -- markdown rendered and sanitized on the server, see `renderUntrustedMarkdown` -->
          <div
            class="text-[15px]/[1.7] text-pretty text-toned *:first:mt-0 *:last:mb-0 [&_a]:text-highlighted [&_a]:underline [&_blockquote]:my-4 [&_blockquote]:border-s-2 [&_blockquote]:border-default [&_blockquote]:ps-4 [&_code]:rounded-sm [&_code]:bg-elevated [&_code]:px-1 [&_h3,&_h4,&_h5,&_h6]:mt-6 [&_h3,&_h4,&_h5,&_h6]:mb-2 [&_h3,&_h4,&_h5,&_h6]:font-medium [&_h3,&_h4,&_h5,&_h6]:text-highlighted [&_hr]:my-6 [&_hr]:border-default [&_li]:my-1 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:my-4 [&_strong]:font-medium [&_strong]:text-highlighted [&_ul]:my-4 [&_ul]:list-disc [&_ul]:ps-5"
            v-html="product.description?.html"
          />
          <!-- eslint-enable vue/no-v-html -->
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
        v-if="related?.types.length"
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
            v-for="item in related.types"
            :key="item.id"
            hydrate-on-visible
            :product="item"
            :sizes="PRODUCT_RECOMMENDATION_IMAGE_SIZES"
          />
        </div>
      </section>
    </div>
  </div>
</template>
