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
  /** A smaller copy of the same image the browser already has, shown until this one has loaded */
  placeholder?: string
}>(), {
  sizes: PRODUCT_IMAGE_SIZES,
  loading: 'lazy'
})

const loaded = ref(false)

watch(() => props.image?.url, () => {
  loaded.value = false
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
    :style="props.placeholder && !loaded ? { background: `url(${JSON.stringify(props.placeholder)}) center / contain no-repeat` } : undefined"
    class="size-full select-none object-contain"
    draggable="false"
    @load="loaded = true"
  />
</template>
