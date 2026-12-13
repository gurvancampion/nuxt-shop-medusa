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
  /** The URL of a landscape image on the backend's file host */
  image: string
  // Shown instead on portrait screens, where a landscape image only shows its middle
  portraitImage?: string | null
  boxes: CoverBox[]
  preload?: boolean
}>()

const $img = useImage()

// Candidate widths, from a phone at 1x up to a wide screen at 2x. The resizer never enlarges an image, so a candidate
// wider than the image serves it at its own width
const widths = [360, 480, 640, 750, 828, 1080, 1280, 1536, 1920, 2400]

// Medusa stores no image dimensions, so the ratios of the demo's banners stand in: 3:2 landscape and 4:5 portrait. They
// only choose the candidate, the image covers its box whatever its own ratio
const LANDSCAPE_RATIO = 1.5
const PORTRAIT_RATIO = 0.8

const portraitMedia = '(orientation: portrait)'

function source(url: string, ratio: number) {
  return {
    src: $img(url, { width: 1920 }),
    srcset: widths.map(width => `${$img(url, { width })} ${width}w`).join(', '),
    // An image that covers its box overflows it on the side it's wider than the box, so it's rendered at the larger of
    // the box's width and the width its height gives
    sizes: props.boxes.map(({ media, width, height }) => `${media ? `${media} ` : ''}max(${width}, ${height} * ${ratio})`).join(', ')
  }
}

const landscape = computed(() => source(props.image, LANDSCAPE_RATIO))
const portrait = computed(() => props.portraitImage ? source(props.portraitImage, PORTRAIT_RATIO) : undefined)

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
  <picture>
    <source
      v-if="portrait"
      :media="portraitMedia"
      :srcset="portrait.srcset"
      :sizes="portrait.sizes"
    >
    <img
      :src="landscape.src"
      :srcset="landscape.srcset"
      :sizes="landscape.sizes"
      alt=""
      v-bind="$attrs"
    >
  </picture>
</template>
