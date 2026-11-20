<script setup lang="ts">
const props = defineProps<{
  product: ProductFormFieldsFragment
  sizes?: string
  /** Opens the media in a fullscreen carousel on click */
  lightbox?: boolean
}>()

const selection = useProduct()

// The image of the selected variant, kept while a selection doesn't resolve to a variant
const variantUrl = ref(selection.selectedVariant?.image?.url)

watch(() => selection.selectedVariant, (variant) => {
  if (variant) variantUrl.value = variant.image?.url ?? undefined
})

const allMedia = computed(() => flattenConnection(props.product.media))

// The images of the variants the options lead to, one per color for instance
const variantUrls = computed(() => new Set([variantUrl.value, ...selection.options.flatMap(option => option.values.map(value => value.variant?.image?.url))].filter(Boolean)))

// Stores lay out a product's media by variant: each variant image comes first, followed by the other photos of that
// variant, like its back and a detail, up to the next variant image. The gallery only shows the run of the selected
// variant, so picking another size keeps the photos of the same color. Media before the first variant image belong to
// every variant, and a product without variant images shows all of its media
const media = computed(() => {
  const items = allMedia.value
  const start = items.findIndex(item => mediaUrl(item) === variantUrl.value)

  if (start < 0) return items

  const end = items.findIndex((item, index) => index > start && variantUrls.value.has(mediaUrl(item)))
  const shared = items.findIndex(item => variantUrls.value.has(mediaUrl(item)))

  return [...items.slice(start, end < 0 ? undefined : end), ...items.slice(0, shared)]
})

// The image of the card the visitor opened, already decoded, so the view transition morphs into a full image
// instead of an empty gallery while the larger one loads
const transition = useProductTransition()
const placeholder = computed(() => {
  const lead = media.value[0]
  const opened = transition.value

  return lead && opened?.src && opened.handle === props.product.handle && opened.url?.split('?')[0] === mediaUrl(lead)?.split('?')[0]
    ? opened.src
    : undefined
})

// Slides render, and so load, only once they may be needed: the slides next to the current one once the page is
// idle, then every slide as soon as the visitor reaches for the gallery. The first image of the other variants loads
// in the background too. Arrows, dots and variant swatches then show an image that is already there
const loaded = ref(new Set<string>())
const current = ref(0)

const load = (indexes: number[]) => {
  const missing = indexes.map(index => media.value[index]?.id).filter((id): id is string => !!id && !loaded.value.has(id))

  if (missing.length) loaded.value = new Set([...loaded.value, ...missing])
}

// The carousel loops, so the first slide sits next to the last
const neighbors = (index: number) => [(index - 1 + media.value.length) % media.value.length, (index + 1) % media.value.length]

const idle = useWhenIdle()
const warmImage = useWarmImage()

const loadLikely = () => {
  if (!idle.value) return

  load(neighbors(current.value))

  for (const url of variantUrls.value) {
    const item = allMedia.value.find(item => mediaUrl(item) === url)

    if (item?.__typename === 'MediaImage' && !media.value.includes(item)) warmImage(item.image, props.sizes ?? PRODUCT_IMAGE_SIZES)
  }
}

watch(idle, loadLikely)

// Another variant's photos start over from its first one, which the carousel remounts on
watch(() => media.value[0]?.id, () => {
  current.value = 0
  loadLikely()
})

// Not before the page is idle, so a pointer that rests where the opened card was doesn't compete with the first image
const loadAll = () => {
  if (!idle.value) return

  load(media.value.map((_, index) => index))

  // The lightbox code too, so the first click opens it without waiting for its chunk
  if (props.lightbox) import('./Lightbox.vue')
}

const select = (index: number) => {
  current.value = index
  load(neighbors(index))
}

// Videos keep their own controls and fullscreen button, the lightbox shows the images and the previews of 3D models
const images = computed(() => media.value.filter(item => item.__typename !== 'ExternalVideo' && !(item.__typename === 'Video' && item.sources.length)))
const currentImage = computed(() => images.value.indexOf(media.value[current.value]!))

const root = useTemplateRef('root')
const carousel = useTemplateRef('carousel')

const enlarged = reactive({ mounted: false, open: false, index: 0, placeholder: undefined as string | undefined })

const openLightbox = () => {
  if (currentImage.value < 0) return

  // The image already on screen, shown in the lightbox until its larger copy has loaded
  const slide = root.value?.querySelectorAll('[data-slot="item"]')[current.value] ?? root.value
  const image = slide?.querySelector('img')

  Object.assign(enlarged, {
    mounted: true,
    open: true,
    index: currentImage.value,
    placeholder: image?.complete ? image.currentSrc : undefined
  })
}

// Clicks on the arrows, the dots and the videos are their own, and the carousel swallows the click that ends a swipe
const onClick = (event: MouseEvent) => {
  if (props.lightbox && (event.target as HTMLElement).localName === 'img') openLightbox()
}

// The gallery comes back on the image the visitor last looked at
const onLightboxSelect = (index: number) => {
  const item = media.value.indexOf(images.value[index]!)

  if (item >= 0 && item !== current.value) carousel.value?.emblaApi?.scrollTo(item, true)
}
</script>

<template>
  <div
    ref="root"
    class="group/gallery relative overflow-hidden bg-elevated"
    :class="props.lightbox && '[&_img]:cursor-zoom-in'"
    @pointerenter="loadAll"
    @touchstart.passive="loadAll"
    @focusin="loadAll"
    @click="onClick"
  >
    <UCarousel
      v-if="media.length > 1"
      ref="carousel"
      :key="media[0]?.id"
      v-slot="{ item, index }"
      :items="media"
      :prev="carouselArrow"
      :next="carouselArrow"
      prev-icon="i-lucide-chevron-left"
      next-icon="i-lucide-chevron-right"
      :ui="{
        // Focusable for the arrow keys. Its ring is inset since the gallery clips its edges, and drawn by `after:` over the slides
        root: 'size-full after:pointer-events-none after:absolute after:inset-0 after:z-1 after:-outline-offset-3 focus-visible:after:outline-3',
        viewport: 'size-full',
        container: 'h-full',
        item: 'h-full bg-elevated',
        prev: 'lg:opacity-0 lg:group-hover/gallery:opacity-100 lg:focus-visible:opacity-100',
        next: 'lg:opacity-0 lg:group-hover/gallery:opacity-100 lg:focus-visible:opacity-100',
        dots: 'bottom-7'
      }"
      arrows
      dots
      fade
      loop
      @select="select"
    >
      <ProductMedia
        v-if="index === 0 || loaded.has(item.id)"
        :media="item"
        :sizes="props.sizes"
        loading="eager"
        :fetchpriority="index === 0 ? 'high' : 'low'"
        :preload="index === 0"
        :placeholder="index === 0 ? placeholder : undefined"
        :style="index === 0 ? { viewTransitionName: productTransitionName(props.product.handle) } : undefined"
        :title="`${props.product.title}${index !== 0 ? ` (${index})` : ''}`"
      />
    </UCarousel>

    <ProductMedia
      v-else-if="media[0]"
      :media="media[0]"
      :sizes="props.sizes"
      :title="props.product.title"
      loading="eager"
      preload
      :placeholder="placeholder"
      :style="{ viewTransitionName: productTransitionName(props.product.handle) }"
    />

    <!-- Keyboard and screen reader access to the lightbox, a click on the image does the same -->
    <UButton
      v-if="props.lightbox && currentImage >= 0"
      icon="i-lucide-maximize-2"
      color="neutral"
      variant="glass"
      :aria-label="$t('product.lightbox.open')"
      class="absolute end-6 bottom-6 size-11 justify-center rounded-full opacity-0 transition-opacity duration-250 focus-visible:opacity-100 lg:group-hover/gallery:opacity-100"
      :ui="{ leadingIcon: 'size-4.5' }"
      @click="openLightbox"
    />

    <LazyProductLightbox
      v-if="enlarged.mounted"
      v-model:open="enlarged.open"
      :media="images"
      :title="props.product.title"
      :index="enlarged.index"
      :placeholder="enlarged.placeholder"
      @select="onLightboxSelect"
    />

    <slot />
  </div>
</template>
