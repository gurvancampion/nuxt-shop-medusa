<script setup lang="ts">
import { useCartAnalytics } from '@shopify/hydrogen/vue'

useCartAnalytics()
</script>

<template>
  <div class="relative">
    <AppHeader />

    <UMain>
      <slot />
    </UMain>

    <!-- Server rendered, its code only loads once it scrolls into view -->
    <LazyAppFooter hydrate-on-visible />
  </div>
</template>
