<script setup lang="ts">
import { normalizeSearchTerm } from '#shared/search'

// The search results: the products the search route finds for `q`, most relevant first or by price, with the filters
// and load more of the listings, see `useListing`. Without a term, the page only asks for one and sends no search.
// The page renders the visitor's cart and session, so it is never cached, see `routeRules`
const { t } = useI18n()
const localePath = useLocalePath()

const sortOptions = useSortOptions(SEARCH_SORTS)

// Whether the URL has a term to search for. Without one, the page loads nothing from the backend
const routeSearch = useRouteSearch()
const searching = computed(() => !!parseListingParams(routeSearch.value, SEARCH_SORTS).term)

// The types of the type filter, like on all products. Without the catalog the page still finds products, with no type
// filter, and isn't cached, see `CollectionTabs`
const { data: menu } = await useMenu('main-menu')
const { data: catalog } = await useCatalog({ enabled: searching })

const sections = useCatalogSections(catalog, menu)

const { dataSearch, term, products, range, loadingPage, count, filters, pending } = await useListing({
  key: 'search',
  scope: undefined,
  sorts: SEARCH_SORTS,
  search: true,
  types: () => sections.value.types
})

// The form submits like a link with JavaScript: a new term starts a new search, without the filters, sort and page of
// the previous one, as the plain form does without JavaScript
const submit = async (event: SubmitEvent) => {
  const form = event.target as HTMLFormElement
  const value = new FormData(form).get(LISTING_PARAMS.term)
  const q = normalizeSearchTerm(typeof value === 'string' ? value : undefined)

  event.preventDefault()

  await navigateTo({ path: localePath('/search'), query: q ? { [LISTING_PARAMS.term]: q } : {} })
}

// The term only ever reaches the page as text: Vue escapes it in the HTML, Unhead in the title
usePageSeo({
  title: () => term.value ? t('search.results', { term: term.value }) : t('search.label'),
  description: () => t('search.description')
})
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader :title="$t('search.label')">
      <form
        method="get"
        :action="localePath('/search')"
        role="search"
        class="mx-auto mt-7 flex max-w-160 gap-2"
        @submit="submit"
      >
        <UInput
          :key="term"
          :name="LISTING_PARAMS.term"
          type="search"
          :default-value="term"
          :placeholder="$t('search.placeholder')"
          :aria-label="$t('search.label')"
          autocomplete="off"
          icon="i-lucide-search"
          class="grow"
          :ui="{
            base: 'h-13 ps-12 text-base [&::-webkit-search-cancel-button]:appearance-none',
            leading: 'ps-4',
            leadingIcon: 'size-5 text-muted'
          }"
        />

        <UButton
          type="submit"
          size="xl"
          :label="$t('search.submit')"
          class="h-13 px-7"
        />
      </form>

      <p
        role="status"
        class="mt-4 text-[15px] text-muted"
      >
        {{ term && count !== undefined ? $t('search.count', { term, count }, count) : $t('search.prompt') }}
      </p>
    </UPageHeader>

    <CollectionBrowser
      v-if="term"
      :data-search="dataSearch"
      :sort-options="sortOptions"
      :term="term"
      :count="count"
      :filters="filters"
      :products="products"
    >
      <CollectionProducts
        :products="products"
        :range="range"
        :data-search="dataSearch"
        :pending="pending"
        :loading-page="loadingPage"
      />
    </CollectionBrowser>
  </UContainer>
</template>
