<script setup lang="ts">
const props = defineProps<{
  product: ProductFormFieldsFragment
  sizes?: string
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
  if (idle.value) load(media.value.map((_, index) => index))
}

const select = (index: number) => {
  current.value = index
  load(neighbors(index))
}
</script>

<template>
  <div
    class="group/gallery relative overflow-hidden bg-elevated"
    @pointerenter="loadAll"
    @touchstart.passive="loadAll"
    @focusin="loadAll"
  >
    <UCarousel
      v-if="media.length > 1"
      :key="media[0]?.id"
      v-slot="{ item, index }"
      :items="media"
      :prev="carouselArrow"
      :next="carouselArrow"
      prev-icon="i-lucide-chevron-left"
      next-icon="i-lucide-chevron-right"
      :ui="{
        root: 'size-full',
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

    <slot />
  </div>
</template>
