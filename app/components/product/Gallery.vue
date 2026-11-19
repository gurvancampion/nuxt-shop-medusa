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

// The other slides load once the page is idle, after the image the page opens on
const idle = useWhenIdle()

watch(variantIndex, index => carousel.value?.emblaApi?.scrollTo(index))
</script>

<template>
  <div class="group/gallery relative overflow-hidden bg-elevated">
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
    >
      <ProductMedia
        v-if="index === startIndex || idle"
        :media="item"
        :sizes="props.sizes"
        :loading="index === startIndex ? 'eager' : 'lazy'"
        :fetchpriority="index === startIndex ? 'high' : 'low'"
        :preload="index === startIndex"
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
      :style="{ viewTransitionName: productTransitionName(props.product.handle) }"
    />

    <slot />
  </div>
</template>
