<script setup lang="ts">
const props = defineProps<{
  to: string
  title: string
  /** The URL of its image, resized by Nuxt Image's built-in resizer */
  image?: string | null
  /** The URL of another view of the product, shown on hover */
  hoverImage?: string | null
  meta?: string
  /** A two column tile as tall as a three column one, inside an `@container` grid with `gap-x-8` */
  wide?: boolean
  /** Shows the whole image, for product shots that would lose their top and bottom in a 4:3 frame */
  contain?: boolean
}>()

const { active: hoverActive, loaded: hoverLoaded, listeners: hoverListeners } = useHoverImage(() => props.hoverImage)
</script>

<template>
  <li
    class="group text-center"
    v-on="hoverListeners"
  >
    <NuxtLink
      :to="props.to"
      tabindex="-1"
      aria-hidden="true"
      class="relative block overflow-hidden rounded-lg bg-elevated"
      :class="props.wide ? 'h-[calc((100cqw-4rem)/4)]' : 'aspect-4/3'"
    >
      <!-- Cropped a bit above center, where portrait collection images usually have a face -->
      <NuxtImg
        v-if="props.image"
        :src="props.image"
        alt=""
        :sizes="props.wide ? '400px' : '256px'"
        class="size-full transition-transform duration-500 ease-soft group-hover:scale-104"
        :class="props.contain ? 'object-contain' : 'object-cover object-[50%_30%]'"
      />

      <NuxtImg
        v-if="props.hoverImage && hoverActive"
        :src="props.hoverImage"
        alt=""
        :sizes="props.wide ? '400px' : '256px'"
        class="absolute inset-0 size-full opacity-0 transition duration-500 ease-soft group-hover:scale-104"
        :class="[props.contain ? 'object-contain' : 'object-cover object-[50%_30%]', { 'group-hover:opacity-100 group-has-focus-visible:opacity-100': hoverLoaded }]"
        @load="hoverLoaded = true"
      />
    </NuxtLink>

    <NuxtLink
      :to="props.to"
      class="mt-3.5 block rounded-md text-[17px]/[1.25] font-medium"
    >
      {{ props.title }}
    </NuxtLink>

    <p class="mt-1.5 flex justify-center text-sm text-muted">
      <slot name="meta">
        <span v-if="props.meta">{{ props.meta }}</span>
      </slot>
    </p>
  </li>
</template>
