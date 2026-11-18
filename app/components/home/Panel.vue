<script setup lang="ts">
const props = defineProps<{
  title: string
  text?: string
  image?: ImageFieldsFragment | null
  to: string
  label: string
}>()
</script>

<template>
  <section class="group relative flex min-h-160 flex-col items-center overflow-hidden bg-accented px-6 pt-14 pb-14 text-center md:min-h-205">
    <NuxtImg
      v-if="props.image"
      provider="shopify"
      :src="props.image.url"
      :alt="props.image.altText ?? ''"
      :width="props.image.width ?? undefined"
      :height="props.image.height ?? undefined"
      sizes="xs:100vw md:50vw lg:50vw xl:50vw 2xl:50vw"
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
