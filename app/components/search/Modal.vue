<script setup lang="ts">
import type { PredictiveSearchType } from '#shopify/storefront'

import { PredictiveSearchProvider } from '@shopify/hydrogen/vue'

const open = ref(false)

// Outside the template, so every render passes the same array. The provider replaces its store, and drops the results,
// whenever it gets a new one, which emptied the list as soon as the palette started to close
const types: PredictiveSearchType[] = ['QUERY', 'PRODUCT', 'COLLECTION', 'ARTICLE']
const localePath = useLocalePath()
const route = useRoute()

const { params: localization } = useLocalization()

// Fetched once the search is about to open, so every page doesn't carry suggestions most visitors never see
const { data: suggestions, status, execute } = useStorefrontData(localizedKey('search-suggestions'), `#graphql
  query FetchSearchSuggestions($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    products(first: 4, sortKey: BEST_SELLING) {
      nodes {
        handle
        title
        selectedOrFirstAvailableVariant {
          image {
            ...ImageFields
          }
          price {
            ...PriceFields
          }
        }
      }
    }
    collections(first: 5) {
      nodes {
        handle
        title
        image {
          ...ImageFields
        }
        # Like the predictive search results, see shared/search.ts
        portraitImage: metafield(namespace: "custom", key: "portrait_image") {
          reference {
            ... on MediaImage {
              image {
                ...ImageFields
              }
            }
          }
        }
      }
    }
    articles(first: 3, sortKey: PUBLISHED_AT, reverse: true) {
      nodes {
        handle
        title
        blog {
          handle
        }
        image {
          ...ImageFields
        }
      }
    }
  }
`, {
  variables: localization,
  cache: 'long',
  immediate: false
})

// Again after a failure, the next time the search opens
const loadSuggestions = () => {
  if (status.value === 'idle' || status.value === 'error') execute()
}

// The palette and its fuzzy matching weigh more than the rest of the header, so they load once the page is idle.
// iOS only raises the keyboard when the input gets focus within the tap, so they can't wait for the first search.
onNuxtReady(() => prefetchComponents('SearchPalette'))

watch(open, value => value && loadSuggestions())

const openSearch = (event: MouseEvent) => {
  event.preventDefault()

  open.value = true
}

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
      <PredictiveSearchProvider
        :types="types"
        :search-action="localePath('/search')"
      >
        <!-- By name, so it renders the global component prefetched on idle. <LazySearchPalette> would get its own async wrapper -->
        <component
          :is="'SearchPalette'"
          :suggestions="suggestions"
          :loading-suggestions="status === 'idle' || status === 'pending'"
          @close="open = false"
        />
      </PredictiveSearchProvider>
    </template>
  </UModal>
</template>
