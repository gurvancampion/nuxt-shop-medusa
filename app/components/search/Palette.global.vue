<script lang="ts">
import type { NuxtApp } from '#app'
import type { CommandPaletteGroup, CommandPaletteItem } from '@nuxt/ui'
import type { ComputedRef } from 'vue'
import type { ContentSearchEntry } from '#shared/content'
import type { Market } from '#shared/types/market'

import { matchSearch, normalizeSearchTerm } from '#shared/search'

/** The payload key of the content the palette matches in a language, see `server/api/content/search.get.ts` */
const contentKey = (language: string) => `search-content-${language}`

/** The articles, pages and policies of a language, from the payload, else fetched once and kept there */
const fetchSearchContent = (language: string, nuxtApp: NuxtApp = useNuxtApp()) => {
  const key = contentKey(language)
  const cached = keepCachedData(key, nuxtApp) as ContentSearchEntry[] | undefined

  if (cached) return Promise.resolve(cached)

  return loadOnce(key, async () => {
    const content = await $fetch('/api/content/search', { query: { language } })

    nuxtApp.payload.data[key] = content

    return content
  }, nuxtApp)
}

/**
 * Loads what the palette shows before the shopper types: the featured products, the catalog's collections and
 * categories, and the content it matches, the latest articles first. Called when the search is about to open, in the
 * app's context, see `SearchModal`. A part that fails here loads again when the palette opens
 */
export const prefetch = (market: Market) => {
  const nuxtApp = useNuxtApp()

  return Promise.allSettled([
    fetchCatalog(market, nuxtApp),
    fetchFeaturedProducts(market, nuxtApp),
    fetchSearchContent(market.language, nuxtApp)
  ])
}
</script>

<script setup lang="ts">
interface SearchItem extends CommandPaletteItem {
  /** A product's price */
  price?: ProductPrice
  priceRange?: boolean
  /** The language of an article or a page shown in the default language, see `useContentLang` */
  lang?: string
}

const emit = defineEmits<{
  close: []
}>()

/** How long the palette waits after the last key before it asks the search route, in milliseconds */
const SEARCH_DELAY = 200
/** Products, collections, articles and pages shown for a term, each */
const LIMIT = 5

const localePath = useLocalePath()
const market = useMarket()
const nuxtApp = useNuxtApp()
const { t } = useI18n()
const { language } = useLocalization()
const { store } = useAppConfig()
const contentLang = useContentLang()

// The suggestions, from the payload when the page or the button's hover already loaded them
const { data: catalog, status: catalogStatus } = useCatalog({ lazy: true })
const { data: featured, status: featuredStatus } = useFeaturedProducts({ lazy: true })
const { data: content, status: contentStatus } = useAsyncData(() => contentKey(language.value), app => fetchSearchContent(language.value, app), {
  lazy: true,
  getCachedData: keepCachedData
})

const loadingSuggestions = computed(() => [catalogStatus, featuredStatus, contentStatus].some(status => status.value === 'pending'))

// The main menu tells departments from types. `useMenu` reads it from the state without waiting: its items are made in
// setup, only handed over once the promise settles
const menuItems = shallowRef<ComputedRef<MenuItem[]>>()
const mainMenu = computed(() => menuItems.value?.value ?? [])

useMenu('main-menu').then(({ data }) => {
  menuItems.value = data
})

// The collections and categories a shopper can open: the departments of the main menu, then the collections and the
// types, as the mega menu offers them, without the hidden ones. Nested categories have no link of their own
const entries = computed(() => {
  const { departments, types } = catalogSections(catalog.value, mainMenu.value, store.collection.hidden)
  const collections = (catalog.value?.collections ?? []).filter(collection => !store.collection.hidden.includes(collection.handle))

  return [...new Map([...departments, ...sortByMenu([...collections, ...types], mainMenu.value)].map(entry => [entry.id, entry])).values()]
})

const searchTerm = ref('')
const term = computed(() => normalizeSearchTerm(searchTerm.value))

// The products of the term, from the search route, see `loadListing`. A request waits for a pause in the typing, and a
// new term aborts the one before, so an earlier answer never replaces a later one
const found = shallowRef<{ term: string, products: ProductCard[], count: number }>()
const searching = ref(false)
const failed = ref(false)

let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined

const searchProducts = async (value: string) => {
  const current = controller = new AbortController()

  try {
    const listing = await withTimeout(signal => loadListing(nuxtApp.$catalog, market.value, {
      term: value,
      sort: 'relevance',
      page: 1,
      perPage: LIMIT
    }, { signal }), CATALOG_TIMEOUT, current.signal)

    if (controller !== current) return

    found.value = { term: value, products: listing.products, count: listing.count }
    failed.value = false
  } catch {
    if (controller !== current) return

    found.value = { term: value, products: [], count: 0 }
    failed.value = true
  } finally {
    if (controller === current) searching.value = false
  }
}

watch(term, (value) => {
  clearTimeout(timer)
  controller?.abort()
  controller = undefined

  if (!value || !hasBackend(nuxtApp)) {
    found.value = undefined
    searching.value = false
    failed.value = false

    return
  }

  searching.value = true
  timer = setTimeout(() => searchProducts(value), SEARCH_DELAY)
})

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})

// Every row leads with a 40px tile, so icons go through the avatar too
const toAvatar = (src: string | undefined, icon: string, alt = '') => ({ src, alt, icon, size: 'xl' as const })

// The square tile only shows the middle of a landscape banner, so the portrait one goes first
const toEntryItem = (entry: CatalogEntry): SearchItem => ({
  label: entry.title,
  to: localePath(`/collections/${entry.handle}`),
  avatar: toAvatar(entry.portraitImage ?? entry.image, 'i-lucide-layout-grid'),
  onSelect: () => emit('close')
})

const toProductItem = (product: ProductCard): SearchItem => ({
  label: product.title,
  to: localePath(`/products/${product.handle}`),
  avatar: toAvatar(product.image, 'i-lucide-image'),
  price: product.price,
  priceRange: product.priceRange,
  onSelect: () => emit('close')
})

const toContentItem = (entry: ContentSearchEntry, image: boolean): SearchItem => ({
  label: entry.title,
  to: localePath(entry.path),
  avatar: toAvatar(image ? entry.image?.src : undefined, entry.kind === 'article' ? 'i-lucide-file-text' : 'i-lucide-file'),
  lang: contentLang(entry),
  onSelect: () => emit('close')
})

const articles = computed(() => content.value?.filter(entry => entry.kind === 'article') ?? [])
const pages = computed(() => content.value?.filter(entry => entry.kind !== 'article') ?? [])

// Before the shopper types, like the template: a few products, collections and the latest articles
const suggestionGroups = computed<CommandPaletteGroup<SearchItem>[]>(() => [
  {
    id: 'products',
    label: t('search.products'),
    items: featured.value?.products.map(toProductItem)
  },
  {
    id: 'collections',
    label: t('search.collections'),
    items: entries.value.slice(0, LIMIT).map(toEntryItem)
  },
  {
    id: 'articles',
    label: t('search.articles'),
    items: articles.value.slice(0, 3).map(entry => toContentItem(entry, false))
  }
])

// Matched here rather than by the palette's fuzzy search, which would also match letters scattered through a word.
// Collections match their translated title and their handle, so an English word finds them in every market
const resultGroups = computed<CommandPaletteGroup<SearchItem>[]>(() => {
  const value = term.value

  if (!value) return []

  return [
    // First so Enter opens the full results, like submitting a search form
    {
      id: 'all',
      items: [{
        label: t('search.all', { term: value }),
        to: localePath({ path: '/search', query: { [LISTING_PARAMS.term]: value } }),
        avatar: toAvatar(undefined, 'i-lucide-search'),
        onSelect: () => emit('close')
      }]
    },
    {
      id: 'products',
      label: t('search.products'),
      items: found.value?.products.map(toProductItem)
    },
    {
      id: 'collections',
      label: t('search.collections'),
      items: matchSearch(entries.value, value, entry => [entry.title, entry.handle]).slice(0, LIMIT).map(toEntryItem)
    },
    {
      id: 'articles',
      label: t('search.articles'),
      items: matchSearch(articles.value, value, entry => [entry.title, entry.description, entry.tags]).slice(0, LIMIT).map(entry => toContentItem(entry, true))
    },
    {
      id: 'pages',
      label: t('search.pages'),
      items: matchSearch(pages.value, value, entry => [entry.title, entry.description]).slice(0, LIMIT).map(entry => toContentItem(entry, false))
    }
  ]
})

// The palette doesn't filter, every group is already the term's
const groups = computed(() => (term.value ? resultGroups.value : suggestionGroups.value).map(group => ({ ...group, ignoreFilter: true })))

// What a screen reader hears once the results of a term are in, the count of rows below "All results"
const suggestionCount = computed(() => resultGroups.value.slice(1).reduce((count, group) => count + (group.items?.length ?? 0), 0))
const announcement = computed(() => {
  if (!term.value || searching.value) return ''

  return suggestionCount.value
    ? t('search.suggestions', { term: term.value, count: suggestionCount.value }, suggestionCount.value)
    : t('search.count', { term: term.value, count: 0 }, 0)
})
</script>

<template>
  <UCommandPalette
    v-model:search-term="searchTerm"
    :loading="searching || (!term && loadingSuggestions)"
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
    <template #item-label="{ item, ui }">
      <span
        :lang="item.lang"
        :class="ui.itemLabelBase({ class: 'font-medium text-highlighted' })"
      >{{ item.label }}</span>
    </template>

    <template #item-trailing="{ item }">
      <ProductPrice
        v-if="item.price"
        :price="item.price"
        :from="item.priceRange"
        class="justify-end text-sm text-muted"
      />
    </template>

    <template #empty>
      <p v-if="term || !loadingSuggestions">
        {{ term ? $t('search.count', { term, count: 0 }, 0) : $t('search.prompt') }}
      </p>
    </template>

    <template
      v-if="failed"
      #footer
    >
      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="$t('search.error')"
        class="rounded-none"
      />
    </template>
  </UCommandPalette>

  <!-- The palette's list changes as the shopper types, which a screen reader doesn't follow by itself -->
  <p
    role="status"
    class="sr-only"
  >
    {{ announcement }}
  </p>
</template>
