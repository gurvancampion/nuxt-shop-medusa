<script setup lang="ts">
const props = defineProps<{
  product: Pick<ProductDetail, 'handle' | 'title' | 'images'>
  sizes?: string
  /** Opens the images in a fullscreen carousel on click */
  lightbox?: boolean
}>()

const form = useProductForm()

// Until a variant is chosen, every image of the product. Then the images of that variant: its own first, like the ones
// of its colour, then the product's images that belong to no variant, see `toProductDetail`. Picking another size keeps
// the images of the same colour. A variant without images of its own shows the product's other images
const media = computed<ProductImage[]>(() => {
  const variant = form.selectedVariant.value

  if (!form.chosen.value || !variant?.images.length) return props.product.images

  return variant.images.flatMap(id => props.product.images.find(image => image.id === id) ?? [])
})

// The first image of the variants the options lead to, one per colour for instance
const variantUrls = computed(() => new Set(form.options.value.flatMap(option => option.values.map(value => value.image)).filter(Boolean)))

// The image of the card the visitor opened, already decoded, so the gallery shows a full image instead of an empty one
// while the larger one loads
const openedProduct = useOpenedProduct()
const placeholder = computed(() => {
  const lead = media.value[0]
  const opened = openedProduct.value

  return lead && opened?.src && opened.handle === props.product.handle && opened.url?.split('?')[0] === lead.url.split('?')[0]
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
    if (!media.value.some(image => image.url === url)) warmImage(url, props.sizes ?? PRODUCT_IMAGE_SIZES)
  }
}

watch(idle, loadLikely)

// Another variant's images start over from its first one, which the carousel remounts on
watch(() => media.value.map(image => image.id).join(), () => {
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

const root = useTemplateRef('root')
const carousel = useTemplateRef('carousel')

const enlarged = reactive({ mounted: false, open: false, index: 0, placeholder: undefined as string | undefined })

const openLightbox = () => {
  if (!media.value[current.value]) return

  // The image already on screen, shown in the lightbox until its larger copy has loaded
  const slide = root.value?.querySelectorAll('[data-slot="item"]')[current.value] ?? root.value
  const image = slide?.querySelector('img')

  Object.assign(enlarged, {
    mounted: true,
    open: true,
    index: current.value,
    placeholder: image?.complete ? image.currentSrc : undefined
  })
}

// Clicks on the arrows and the dots are their own, and the carousel swallows the click that ends a swipe
const onClick = (event: MouseEvent) => {
  if (props.lightbox && (event.target as HTMLElement).localName === 'img') openLightbox()
}

// The gallery comes back on the image the visitor last looked at
const onLightboxSelect = (index: number) => {
  if (index !== current.value) carousel.value?.emblaApi?.scrollTo(index, true)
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
      :key="media.map(image => image.id).join()"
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
      <ProductImage
        v-if="index === 0 || loaded.has(item.id)"
        :src="item.url"
        :alt="`${props.product.title}${index !== 0 ? ` (${index})` : ''}`"
        :sizes="props.sizes"
        loading="eager"
        :fetchpriority="index === 0 ? 'high' : 'low'"
        :preload="index === 0"
        :placeholder="index === 0 ? placeholder : undefined"
      />
    </UCarousel>

    <ProductImage
      v-else-if="media[0]"
      :src="media[0].url"
      :alt="props.product.title"
      :sizes="props.sizes"
      loading="eager"
      preload
      :placeholder="placeholder"
    />

    <!-- Keyboard and screen reader access to the lightbox, a click on the image does the same -->
    <UButton
      v-if="props.lightbox && media.length"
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
      :images="media"
      :title="props.product.title"
      :index="enlarged.index"
      :placeholder="enlarged.placeholder"
      @select="onLightboxSelect"
    />

    <slot />
  </div>
</template>
