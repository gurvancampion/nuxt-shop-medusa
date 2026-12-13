<script setup lang="ts">
defineProps<{
  /** A day, `YYYY-MM-DD`, shown as that day whatever the visitor's time zone */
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
      time-zone="UTC"
    />
    <template v-if="author">
      · {{ author }}
    </template>
  </p>
</template>
