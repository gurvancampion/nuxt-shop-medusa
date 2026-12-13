<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** The image's URL on the backend's file host, resized by Nuxt Image's built-in resizer */
  src?: string | null
  /** Medusa stores no alternative text, so it's the product's title */
  alt?: string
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

watch(() => props.src, () => {
  loaded.value = false
})
</script>

<template>
  <NuxtImg
    v-if="props.src"
    :src="props.src"
    :alt="props.alt ?? ''"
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
