<script setup lang="ts">
import type { ProductFilter } from '#shopify/storefront'

import { getSortByValue, parseCollectionParams } from '@shopify/hydrogen'

const { shopify: { collection: { perPage } } } = useAppConfig()
const { params: localization } = useLocalization()
const localePath = useLocalePath()
const storefront = useStorefront()
const search = useRouteSearch()
const { t } = useI18n()

const key = localizedKey('search')

const { data, error, status } = await useAsyncData(key, async () => {
  const dataSearch = search.value
  const params = new URLSearchParams(dataSearch)
  const term = params.get('q')?.trim() ?? ''

  if (!term) return { dataSearch, term }

  const { filters, sortKey, reverse } = parseCollectionParams(params)
  const before = params.get('before')

  const { data } = await storefront.request(`#graphql
    query FetchSearchResults(
      $term: String!,
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $sortKey: SearchSortKeys,
      $reverse: Boolean,
      $filters: [ProductFilter!],
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      localization {
        country {
          currency {
            isoCode
          }
        }
      }
      search(
        query: $term,
        types: [PRODUCT],
        first: $first,
        last: $last,
        after: $after,
        before: $before,
        sortKey: $sortKey,
        reverse: $reverse,
        productFilters: $filters
      ) {
        totalCount
        productFilters {
          ...FilterFields
        }
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
        nodes {
          __typename
          ... on Product {
            ...ProductFields
          }
        }
      }
    }
  `, {
    variables: {
      term,
      ...(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined }),
      sortKey: sortKey === 'PRICE' ? 'PRICE' : 'RELEVANCE',
      reverse: sortKey === 'PRICE' && reverse,
      filters: filters as ProductFilter[],
      ...localization.value
    },
    cache: 'short'
  })

  return {
    dataSearch,
    term,
    currencyCode: data?.localization.country.currency.isoCode,
    results: data?.search
  }
}, {
  watch: [search]
})

if (error.value) throw toQueryError(error.value)

// Filter, sort and pagination refetch on the client after setup, so their errors need to reach the error page too
watch(error, (value) => {
  if (value) showError(toQueryError(value))
})

const term = computed(() => data.value?.term ?? '')
const results = computed(() => data.value?.results)
const { nodes: products, pageInfo, loading: loadingPage } = useLoadMore({
  scope: key,
  search: () => data.value?.dataSearch,
  nodes: () => results.value?.nodes.filter(node => node.__typename === 'Product') ?? [],
  pageInfo: () => results.value?.pageInfo
})

const defaultSort = getSortByValue('RELEVANCE', false)

const sortOptions = computed(() => [
  { label: t('sort.relevance'), value: defaultSort },
  { label: t('sort.priceAscending'), value: getSortByValue('PRICE', false) },
  { label: t('sort.priceDescending'), value: getSortByValue('PRICE', true) }
])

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
      >
        <UInput
          :key="term"
          name="q"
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
        {{ results ? $t('search.count', { term, count: results.totalCount }, results.totalCount) : $t('search.prompt') }}
      </p>
    </UPageHeader>

    <CollectionBrowser
      v-if="data && results"
      :handle="`search:${term}`"
      :data-search="data.dataSearch"
      :filters="results.productFilters"
      :currency-code="data.currencyCode"
      :sort-options="sortOptions"
      :default-sort="defaultSort"
      :term="term"
      :count="results.totalCount"
      :products="products"
    >
      <CollectionProducts
        :products="products"
        :page-info="pageInfo"
        :pending="status === 'pending'"
        :loading-page="loadingPage"
      />
    </CollectionBrowser>

    <ShopifySearchView
      v-if="term && results"
      :data="{ searchTerm: term, searchResults: { totalCount: results.totalCount } }"
    />
  </UContainer>
</template>
