<script setup lang="ts">
import { useCartAnalytics } from '@shopify/hydrogen/vue'

useCartAnalytics()

// Moves focus without a navigation or a hash in the URL, and without scrolling the content under the sticky header.
// `external` keeps `NuxtLink` out of it, since it navigates even when the click is prevented
function skipToContent(event: MouseEvent) {
  event.preventDefault()
  document.getElementById('main')?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="relative">
    <UButton
      to="#main"
      external
      no-rel
      :label="$t('header.skipToContent')"
      color="neutral"
      size="sm"
      class="fixed top-3 start-3 z-100 not-focus:sr-only"
      @click="skipToContent"
    />

    <AppHeader />

    <UMain
      id="main"
      tabindex="-1"
      class="outline-none"
    >
      <slot />
    </UMain>

    <!-- Server rendered, its code only loads once it scrolls into view -->
    <LazyAppFooter hydrate-on-visible />

    <!-- What an agent is doing on the page through WebMCP, with a way to stop it -->
    <AppAgentActivity />
  </div>
</template>
