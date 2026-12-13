<script setup lang="ts">
import type { CoverBox } from './CoverImage.vue'

const props = defineProps<{
  title: string
  text?: string
  /** The URL of its landscape image, see `CoverImage` */
  image?: string | null
  to: string
  label: string
  // Alone in its row, the panel spans the full width
  wide?: boolean
}>()

// Half the width from `md` next to another panel, at least as tall as the section's `min-h-205` and `min-h-160`
const boxes = computed<CoverBox[]>(() => [
  { media: '(min-width: 768px)', width: props.wide ? '100vw' : '50vw', height: '820px' },
  { width: '100vw', height: '640px' }
])
</script>

<template>
  <section class="group relative flex min-h-160 flex-col items-center overflow-hidden bg-accented px-6 pt-14 pb-14 text-center md:min-h-205">
    <HomeCoverImage
      v-if="props.image"
      :image="props.image"
      :boxes="boxes"
      loading="lazy"
      class="absolute inset-0 size-full object-cover transition-transform duration-1200 ease-soft group-hover:scale-103"
    />

    <div
      aria-hidden="true"
      class="absolute inset-0 image-scrim"
    />

    <div class="relative flex flex-1 flex-col justify-center pb-10">
      <h2 class="text-5xl/[1.05] font-semibold tracking-[-0.02em] text-inverted">
        {{ props.title }}
      </h2>

      <p
        v-if="props.text"
        class="mx-auto mt-3 max-w-md text-lg font-medium text-inverted"
      >
        {{ props.text }}
      </p>
    </div>

    <UButton
      size="xl"
      :label="props.label"
      :to="props.to"
      class="relative w-full max-w-90 md:w-auto md:min-w-60"
    />
  </section>
</template>
