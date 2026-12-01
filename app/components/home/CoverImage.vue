<script lang="ts">
// The box the image covers, as CSS lengths, from the widest breakpoint to the narrowest
export interface CoverBox {
  media?: string
  width: string
  height: string
}
</script>

<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  image: ImageFieldsFragment
  // Shown instead on portrait screens, where a landscape image only shows its middle
  portraitImage?: ImageFieldsFragment | null
  boxes: CoverBox[]
  preload?: boolean
  // Renders `<img-auto-parallax>`, which estimates the image's depth on the GPU and shifts its layers. It sways while
  // idle and follows a phone's tilt, `setPointer` steers it. The element has no `<picture>`, so it only applies without
  // a portrait image
  parallax?: boolean
}>()

const $img = useImage()

// Candidate widths, from a phone at 1x up to the 4K of the store's images
const widths = [360, 480, 640, 750, 828, 1080, 1280, 1536, 1920, 2400, 3072, 3840]

const portraitMedia = '(orientation: portrait)'

function source(image: ImageFieldsFragment) {
  const natural = image.width ?? widths.at(-1)!
  const candidates = [...new Set([...widths.filter(width => width < natural), Math.min(natural, widths.at(-1)!)])]
  const ratio = Math.round((image.width ?? 1) / (image.height ?? 1) * 1000) / 1000

  return {
    src: $img(image.url, { width: Math.min(natural, 1920) }, { provider: 'shopify' }),
    srcset: candidates.map(width => `${$img(image.url, { width }, { provider: 'shopify' })} ${width}w`).join(', '),
    // An image that covers its box overflows it on the side it's wider than the box, so it's rendered at the larger of
    // the box's width and the width its height gives
    sizes: props.boxes.map(({ media, width, height }) => `${media ? `${media} ` : ''}max(${width}, ${height} * ${ratio})`).join(', '),
    width: image.width ?? undefined,
    height: image.height ?? undefined
  }
}

const landscape = computed(() => source(props.image))
const portrait = computed(() => props.portraitImage ? source(props.portraitImage) : undefined)

// Each screen only preloads the image it shows
if (props.preload) {
  useHead({
    link: () => {
      const link = (image: ReturnType<typeof source>, media?: string) => ({
        rel: 'preload' as const,
        as: 'image' as const,
        imagesrcset: image.srcset,
        imagesizes: image.sizes,
        fetchpriority: 'high' as const,
        media
      })

      return portrait.value
        ? [link(portrait.value, portraitMedia), link(landscape.value, '(orientation: landscape)')]
        : [link(landscape.value)]
    }
  })
}
</script>

<template>
  <img-auto-parallax
    v-if="props.parallax && !portrait"
    :src="landscape.src"
    :srcset="landscape.srcset"
    :sizes="landscape.sizes"
    :width="landscape.width"
    :height="landscape.height"
    :alt="props.image.altText ?? ''"
    idle="sway"
    trigger="gyro"
    v-bind="$attrs"
  />

  <picture v-else>
    <source
      v-if="portrait"
      :media="portraitMedia"
      :srcset="portrait.srcset"
      :sizes="portrait.sizes"
      :width="portrait.width"
      :height="portrait.height"
    >
    <img
      :src="landscape.src"
      :srcset="landscape.srcset"
      :sizes="landscape.sizes"
      :width="landscape.width"
      :height="landscape.height"
      :alt="props.image.altText ?? ''"
      v-bind="$attrs"
    >
  </picture>
</template>
