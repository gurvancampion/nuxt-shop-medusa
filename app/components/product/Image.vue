<script setup lang="ts">
import type { Image } from '#shopify/storefront'

const props = withDefaults(defineProps<{
  image?: Partial<Image>
  title?: string
  sizes?: string
  loading?: 'eager' | 'lazy'
  fetchpriority?: 'high' | 'low'
  /** Adds a `<link rel="preload">` for the image of the largest paint */
  preload?: boolean
}>(), {
  sizes: PRODUCT_IMAGE_SIZES,
  loading: 'lazy'
})
</script>

<template>
  <NuxtImg
    v-if="props.image?.url"
    provider="shopify"
    :src="props.image.url"
    :alt="props.image.altText ?? props.title ?? ''"
    :width="props.image.width ?? undefined"
    :height="props.image.height ?? undefined"
    :sizes="props.sizes"
    :loading="props.loading"
    :fetchpriority="props.fetchpriority ?? (props.loading === 'eager' ? 'high' : undefined)"
    :preload="props.preload ? { fetchPriority: 'high' } : undefined"
    class="size-full select-none object-contain"
    draggable="false"
  />
</template>
