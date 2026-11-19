<script setup lang="ts">
const props = defineProps<{
  to: string
  title: string
  image?: ImageFieldsFragment | null
  meta?: string
  /** A two column tile as tall as a three column one, inside an `@container` grid with `gap-x-8` */
  wide?: boolean
  /** Shows the whole image, for product shots that would lose their top and bottom in a 4:3 frame */
  contain?: boolean
}>()
</script>

<template>
  <li class="group text-center">
    <NuxtLink
      :to="props.to"
      tabindex="-1"
      aria-hidden="true"
      class="block overflow-hidden rounded-lg bg-elevated"
      :class="props.wide ? 'h-[calc((100cqw-4rem)/4)]' : 'aspect-4/3'"
    >
      <!-- Cropped a bit above center, where portrait collection images usually have a face -->
      <NuxtImg
        v-if="props.image"
        provider="shopify"
        :src="props.image.url"
        alt=""
        :width="props.image.width ?? undefined"
        :height="props.image.height ?? undefined"
        :sizes="props.wide ? '400px' : '256px'"
        class="size-full transition-transform duration-500 ease-soft group-hover:scale-104"
        :class="props.contain ? 'object-contain' : 'object-cover object-[50%_30%]'"
      />
    </NuxtLink>

    <NuxtLink
      :to="props.to"
      class="mt-3.5 block text-[17px]/[1.25] font-medium"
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
