<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from '@nuxt/ui'
import type { createPredictiveSearchServerHandlers, PredictiveSearchDataFromHandlers } from '@shopify/hydrogen'
import type { MoneyV2 } from '#shopify/storefront'
import type { PREDICTIVE_SEARCH_COLLECTION_FRAGMENT } from '#shared/search'

import { formatMoney, getPredictiveSearchItemUrl, getSearchResultUrl } from '@shopify/hydrogen'
import { usePredictiveSearch, usePredictiveSearchActions } from '@shopify/hydrogen/vue'

interface SearchItem extends CommandPaletteItem {
  price?: string
}

/** The predictive search results with the fields that `PREDICTIVE_SEARCH_COLLECTION_FRAGMENT` adds */
type SearchData = PredictiveSearchDataFromHandlers<ReturnType<typeof createPredictiveSearchServerHandlers<{ fragments: { collection: typeof PREDICTIVE_SEARCH_COLLECTION_FRAGMENT } }>>>

const props = defineProps<{
  suggestions?: FetchSearchSuggestionsQuery | null
  /** The suggestions are still on their way, so the prompt waits for them */
  loadingSuggestions?: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const routeTemplates = useRuntimeConfig().public._shopify?.routeTemplates ?? {}
const localePath = useLocalePath()
const { locale } = useI18n()

const result = usePredictiveSearch<SearchData, SearchData>(state => state.result)
const loading = usePredictiveSearch(state => state.status === 'loading')
const error = usePredictiveSearch(state => state.error)

const { search } = usePredictiveSearchActions()

const searchTerm = ref('')
const term = computed(() => searchTerm.value.trim())

type Image = { url: string, altText?: string | null } | null | undefined
type Price = Pick<MoneyV2, 'amount' | 'currencyCode'>

// Every row leads with a 40px tile, so icons go through the avatar too. Shopify only fits an image in the requested
// size, so without the crop a landscape image came back 45px tall and looked blurry once stretched to fill the square
const toAvatar = (image: Image, icon?: string) => ({ src: image?.url, alt: image?.altText ?? '', icon, size: 'xl' as const, modifiers: { crop: 'center' } })
const toPrice = (price?: Price) => price ? formatMoney(price, { locale: locale.value }).toString() : undefined

// The square tile only shows the middle of a landscape collection image, so the portrait image of the home hero goes first
const collectionImage = ({ image, portraitImage }: { image?: Image, portraitImage?: { reference?: { image?: Image } | object | null } | null }): Image => {
  const reference = portraitImage?.reference

  return (reference && 'image' in reference ? reference.image : undefined) ?? image
}

const suggestionGroups = computed<CommandPaletteGroup<SearchItem>[]>(() => {
  const { products, collections, articles } = props.suggestions ?? {}

  return [
    {
      id: 'products',
      label: $t('search.products'),
      items: products?.nodes.map(product => ({
        label: product.title,
        to: localePath(`/products/${product.handle}`),
        avatar: toAvatar(product.selectedOrFirstAvailableVariant?.image),
        price: toPrice(product.selectedOrFirstAvailableVariant?.price),
        onSelect: () => emit('close')
      }))
    },
    {
      id: 'collections',
      label: $t('search.collections'),
      items: collections?.nodes.map(collection => ({
        label: collection.title,
        to: localePath(`/collections/${collection.handle}`),
        avatar: toAvatar(collectionImage(collection)),
        onSelect: () => emit('close')
      }))
    },
    {
      id: 'articles',
      label: $t('search.articles'),
      items: articles?.nodes.map(article => ({
        label: article.title,
        to: localePath(`/blogs/${article.blog.handle}/${article.handle}`),
        avatar: toAvatar(undefined, 'i-lucide-file-text'),
        onSelect: () => emit('close')
      }))
    }
  ]
})

const groups = computed<CommandPaletteGroup<SearchItem>[]>(() => {
  if (!term.value) return suggestionGroups.value

  const { queries, products, collections, articles } = result.value.items
  const link = { routes: routeTemplates, term: result.value.term, pathPrefix: localePath('/') }

  return [
    // First so Enter opens the full results, like submitting a search form
    {
      id: 'all',
      ignoreFilter: true,
      items: [{
        label: $t('search.all', { term: term.value }),
        avatar: toAvatar(undefined, 'i-lucide-search'),
        to: getSearchResultUrl({ baseUrl: localePath('/search'), term: term.value }),
        onSelect: () => emit('close')
      }]
    },
    {
      id: 'queries',
      label: $t('search.queries'),
      ignoreFilter: true,
      items: queries.map(query => ({
        label: query.text,
        to: getPredictiveSearchItemUrl(query, { routes: routeTemplates, pathPrefix: localePath('/') }),
        avatar: toAvatar(undefined, 'i-lucide-search'),
        onSelect: () => emit('close')
      }))
    },
    {
      id: 'products',
      label: $t('search.products'),
      ignoreFilter: true,
      items: products.map(product => ({
        label: product.title,
        to: getPredictiveSearchItemUrl(product, link),
        avatar: toAvatar(product.selectedOrFirstAvailableVariant?.image),
        price: toPrice(product.selectedOrFirstAvailableVariant?.price),
        onSelect: () => emit('close')
      }))
    },
    {
      id: 'collections',
      label: $t('search.collections'),
      ignoreFilter: true,
      items: collections.map(collection => ({
        label: collection.title,
        to: getPredictiveSearchItemUrl(collection, link),
        avatar: toAvatar(collectionImage(collection)),
        onSelect: () => emit('close')
      }))
    },
    {
      id: 'articles',
      label: $t('search.articles'),
      ignoreFilter: true,
      items: articles.map(article => ({
        label: article.title,
        to: getPredictiveSearchItemUrl(article, link),
        avatar: toAvatar(article.image, 'i-lucide-file-text'),
        onSelect: () => emit('close')
      }))
    }
  ]
})

watch(searchTerm, search)
</script>

<template>
  <UCommandPalette
    v-model:search-term="searchTerm"
    :loading="loading || (!term && props.loadingSuggestions)"
    :placeholder="$t('search.placeholder')"
    :groups="groups"
    :close="{ color: 'neutral', variant: 'soft', square: true, class: 'size-9 justify-center' }"
    :input="{
      ui: {
        base: 'ps-13 pe-14',
        leading: 'ps-5',
        leadingIcon: 'size-5 text-muted',
        trailing: 'pe-3'
      }
    }"
    :ui="{
      input: '[&>input]:h-15 [&>input]:text-[17px]',
      // The list fills the full screen sheet on phones
      root: 'flex-1',
      content: 'flex-1',
      // On iOS, Reka's scroll lock lets touches through inside a scrollable list, and once the list hits its end the
      // scroll would carry on to the page behind
      viewport: 'divide-y-0 p-2 overscroll-contain',
      group: 'p-0 [&+&]:pt-1',
      label: 'px-3 pt-2.5 pb-1.5 text-[13px] font-normal text-muted',
      item: 'h-13 items-center gap-3 px-3 py-0 text-[15px] data-highlighted:not-data-disabled:before:bg-elevated',
      itemLeadingAvatar: 'rounded-md text-lg',
      itemLabelBase: 'font-medium text-highlighted',
      itemTrailingIcon: 'hidden',
      empty: 'px-3 py-10 text-[15px]',
      footer: 'p-0'
    }"
    @update:open="emit('close')"
  >
    <template #item-trailing="{ item }">
      <span
        v-if="item.price"
        class="text-sm text-muted"
      >
        {{ item.price }}
      </span>
    </template>

    <template #empty>
      <p
        v-if="term || !props.loadingSuggestions"
        role="status"
      >
        {{ term ? $t('search.count', { term, count: 0 }, 0) : $t('search.prompt') }}
      </p>
    </template>

    <template
      v-if="error"
      #footer
    >
      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="$t('search.error')"
        :description="error"
        class="rounded-none"
      />
    </template>
  </UCommandPalette>
</template>
