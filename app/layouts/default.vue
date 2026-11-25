<script setup lang="ts">
import { useCartAnalytics } from '@shopify/hydrogen/vue'

useCartAnalytics()

useDiscountsTool()

const assistant = useAssistant()

// Only browsers with WebMCP offer the assistant, it acts through the page's tools
onMounted(() => {
  assistant.supported.value = !!getModelContext()

  if (!assistant.supported.value && import.meta.dev) console.info('[assistant] WebMCP is off in this browser, so the page offers no tools and the assistant stays hidden. Enable chrome://flags/#enable-webmcp-testing in Chrome to try them.')
})

defineShortcuts({
  meta_i: () => assistant.supported.value && assistant.toggle()
})

// Moves focus without a navigation or a hash in the URL, and without scrolling the content under the sticky header.
// `external` keeps `NuxtLink` out of it, since it navigates even when the click is prevented
function skipToContent(event: MouseEvent) {
  event.preventDefault()
  document.getElementById('main')?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="flex">
    <!-- The assistant's panel pushes the page aside on large screens, so the visitor sees what it does -->
    <div class="relative min-w-0 flex-1">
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

      <AppAssistantButton />
    </div>

    <!-- Its code loads on the first open -->
    <LazyAppAssistant v-if="assistant.mounted.value" />
  </div>
</template>
