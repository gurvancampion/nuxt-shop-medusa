<script setup lang="ts">
defineProps<{
  chip: { label: string, to: string }
}>()
</script>

<template>
  <UButton
    :to="chip.to"
    :label="chip.label"
    :aria-label="$t('filters.remove', { filter: chip.label })"
    color="neutral"
    variant="outline"
    size="sm"
    class="rounded-full font-normal ring-accented hover:bg-transparent hover:ring-inverted"
  />
</template>
