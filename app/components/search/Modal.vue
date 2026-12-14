<script setup lang="ts">
// The header's search button and the search palette it opens. Without JavaScript the button is a link to the search
// page. The palette's code loads once the page is idle, and its data once the search is about to open, so a page
// carries nothing for a search most visitors never open, see `SearchPalette`
const open = ref(false)
const localePath = useLocalePath()
const route = useRoute()
const market = useMarket()
const nuxtApp = useNuxtApp()

// The palette's suggestions: the featured products, the catalog's collections and the content the palette matches.
// Each loads once, from the payload when the page already has it, and again after a failure the next time
const loadSuggestions = () => {
  import('./Palette.global.vue')
    .then(({ prefetch }) => nuxtApp.runWithContext(() => prefetch(market.value)))
    .catch(() => {})
}

// The palette and its matching weigh more than the rest of the header, so they load once the page is idle. iOS only
// raises the keyboard when the input gets focus within the tap, so they can't wait for the first search
onNuxtReady(() => prefetchComponents('SearchPalette'))

watch(open, value => value && loadSuggestions())

const openSearch = (event: MouseEvent) => {
  event.preventDefault()

  open.value = true
}

// Ctrl+K, or ⌘K on a Mac, opens the search and closes it again. Not while the shopper types in another field, like the
// search page's own or the cart note, which keep the key: only the palette's field, so it closes from there
defineShortcuts(computed(() => ({
  meta_k: {
    usingInput: open.value,
    handler: () => {
      open.value = !open.value
    }
  }
})))

watch(() => route.fullPath, () => open.value = false)
</script>

<template>
  <UButton
    :to="localePath('/search')"
    icon="i-lucide-search"
    color="neutral"
    variant="ghost"
    square
    :aria-label="$t('search.label')"
    aria-haspopup="dialog"
    @pointerenter="loadSuggestions"
    @focus="loadSuggestions"
    @click="openSearch"
  />

  <UModal
    v-model:open="open"
    :title="$t('search.label')"
    :description="$t('search.description')"
    :ui="{
      // A full screen sheet on phones like the cart, a floating panel from sm
      content: 'top-0 h-dvh max-h-none w-full max-w-160 translate-y-0 rounded-none ring-0 sm:top-24 sm:h-auto sm:max-h-[calc(100dvh-10rem)] sm:w-[calc(100vw-2rem)] sm:rounded-xl sm:shadow-[0_24px_64px_color-mix(in_oklab,var(--ui-bg-inverted)_18%,transparent)]'
    }"
  >
    <template #content>
      <!-- By name, so it renders the global component prefetched on idle. <LazySearchPalette> would get its own async wrapper -->
      <component
        :is="'SearchPalette'"
        @close="open = false"
      />
    </template>
  </UModal>
</template>
