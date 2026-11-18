<script setup lang="ts">
defineProps<{
  label: string
  links?: { label: string, to: string }[]
}>()
</script>

<template>
  <div
    role="region"
    :aria-label="$t('megaMenu.label', { title: label })"
    class="mx-auto grid max-w-334 gap-16 px-12 pt-12 pb-18"
    :class="links?.length ? 'grid-cols-[minmax(0,1fr)_345px]' : 'grid-cols-1'"
  >
    <div class="min-w-0">
      <slot />
    </div>

    <UNavigationMenu
      v-if="links?.length"
      :items="links"
      orientation="vertical"
      variant="link"
      color="neutral"
      :highlight="false"
      :aria-label="label"
      class="border-s border-default ps-16"
    />
  </div>
</template>
