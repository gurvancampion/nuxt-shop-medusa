<script setup lang="ts">
const props = defineProps<{
  product: ProductFormFieldsFragment
  sizes?: string
}>()

const selection = useProduct()
const carousel = useTemplateRef('carousel')

// The variant image the page was loaded with goes first, so it shows before hydration and without JS.
// The order then stays fixed for this product and later variant changes scroll to their slide.
const leadUrl = ref(selection.selectedVariant?.image?.url)

watch(() => props.product.id, () => {
  leadUrl.value = selection.selectedVariant?.image?.url
})

const media = computed(() => {
  const items = flattenConnection(props.product.media)
  const lead = items.findIndex(item => mediaUrl(item) === leadUrl.value)

  return lead > 0 ? [items[lead]!, ...items.slice(0, lead), ...items.slice(lead + 1)] : items
})

const variantIndex = computed(() => {
  const url = selection.selectedVariant?.image?.url

  return Math.max(0, url ? media.value.findIndex(item => mediaUrl(item) === url) : 0)
})

const startIndex = 0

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

// Slides render, and so load, only once they may be needed: the slides next to the current one and those of the
// other variants once the page is idle, then every slide as soon as the visitor reaches for the gallery.
// Arrows, dots and variant swatches then show an image that is already there
const loaded = ref(new Set([startIndex]))

const load = (indexes: number[]) => {
  const missing = indexes.filter(index => index >= 0 && index < media.value.length && !loaded.value.has(index))

  if (missing.length) loaded.value = new Set([...loaded.value, ...missing])
}

// The carousel loops, so the first slide sits next to the last
const neighbors = (index: number) => [(index - 1 + media.value.length) % media.value.length, (index + 1) % media.value.length]

const variantIndexes = computed(() => selection.options.flatMap(option => option.values
  .map(value => value.variant?.image?.url)
  .filter((url): url is string => !!url)
  .map(url => media.value.findIndex(item => mediaUrl(item) === url))))

const idle = useWhenIdle()

const loadLikely = () => {
  if (idle.value) load([...neighbors(variantIndex.value), ...variantIndexes.value])
}

watch(idle, loadLikely)

watch(() => props.product.id, () => {
  loaded.value = new Set([startIndex])
  loadLikely()
})

// Not before the page is idle, so a pointer that rests where the opened card was doesn't compete with the first image
const loadAll = () => {
  if (idle.value) load(media.value.map((_, index) => index))
}

watch(variantIndex, (index) => {
  load([index, ...neighbors(index)])
  carousel.value?.emblaApi?.scrollTo(index)
})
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
      ref="carousel"
      v-slot="{ item, index }"
      :items="media"
      :start-index="startIndex"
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
      @select="selected => load(neighbors(selected))"
    >
      <ProductMedia
        v-if="loaded.has(index)"
        :media="item"
        :sizes="props.sizes"
        loading="eager"
        :fetchpriority="index === startIndex ? 'high' : 'low'"
        :preload="index === startIndex"
        :placeholder="index === startIndex ? placeholder : undefined"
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
