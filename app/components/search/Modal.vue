<script setup lang="ts">
import { PredictiveSearchProvider } from '@shopify/hydrogen/vue'

const open = ref(false)
const localePath = useLocalePath()
const route = useRoute()

const { params: localization } = useLocalization()

const { data: suggestions } = useStorefrontData(localizedKey('search-suggestions'), `#graphql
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
  cache: 'long'
})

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
    @click="openSearch"
  />

  <UModal
    v-model:open="open"
    :title="$t('search.label')"
    :description="$t('search.description')"
    :ui="{
      content: 'top-4 max-h-[calc(100dvh-2rem)] max-w-160 translate-y-0 rounded-xl shadow-[0_24px_64px_color-mix(in_oklab,var(--ui-bg-inverted)_18%,transparent)] ring-0 sm:top-24 sm:max-h-[calc(100dvh-10rem)]'
    }"
  >
    <template #content>
      <PredictiveSearchProvider
        :types="['QUERY', 'PRODUCT', 'COLLECTION', 'ARTICLE']"
        :search-action="localePath('/search')"
      >
        <SearchPalette
          :suggestions="suggestions"
          @close="open = false"
        />
      </PredictiveSearchProvider>
    </template>
  </UModal>
</template>
