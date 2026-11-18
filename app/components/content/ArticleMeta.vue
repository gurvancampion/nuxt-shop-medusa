<script setup lang="ts">
defineProps<{
  date: string
  author?: string | null
}>()

const { localeProperties } = useI18n()
</script>

<template>
  <p class="text-sm text-muted">
    <NuxtTime
      :datetime="date"
      :locale="localeProperties.language"
      year="numeric"
      month="long"
      day="numeric"
    />
    <template v-if="author">
      · {{ author }}
    </template>
  </p>
</template>
