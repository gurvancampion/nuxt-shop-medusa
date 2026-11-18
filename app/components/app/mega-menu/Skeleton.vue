<script setup lang="ts">
withDefaults(defineProps<{
  count?: number
}>(), {
  count: 6
})
</script>

<template>
  <ul class="grid grid-cols-3 gap-x-8 gap-y-10">
    <li
      v-for="index in count"
      :key="index"
      class="flex flex-col items-center"
    >
      <USkeleton class="aspect-4/3 w-full rounded-lg" />
      <USkeleton class="mt-3.5 h-lh w-1/2 text-[17px]/[1.25]" />
      <USkeleton class="mt-1.5 h-lh w-1/3 text-sm" />
    </li>
  </ul>
</template>
