<script setup lang="ts">
import type { Image } from '#shopify/storefront'

const props = withDefaults(defineProps<{
  image?: Partial<Image>
  title?: string
  sizes?: string
  loading?: 'eager' | 'lazy'
  fetchpriority?: 'high' | 'low'
}>(), {
  sizes: 'xs:100vw sm:100vw md:100vw lg:70vw xl:70vw 2xl:70vw',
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
    class="size-full select-none object-contain"
    draggable="false"
  />
</template>
