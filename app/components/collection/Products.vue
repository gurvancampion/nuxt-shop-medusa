<script setup lang="ts">
const props = defineProps<{
  products: ProductCard[]
  /** The pages on screen, see `useLoadMore` */
  range?: PageRange
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  pending?: boolean
  /** The page being added to the grid, see `useLoadMore` */
  loadingPage?: 'next' | 'previous'
}>()

const route = useRoute()
const search = useRouteSearch()

// A new sort or filter, rather than another page of the same list
const filtering = computed(() => listingListSearch(search.value) !== listingListSearch(props.dataSearch))

// Loading more keeps the grid as it is, only its button shows the wait
const loading = computed(() => filtering.value || (props.pending && !props.loadingPage))

// Plain links, so crawlers and visitors without JavaScript get one page each. With JavaScript the next page is added to
// the grid, and the URL is replaced, so going back from a product lands on the last page loaded, see `useLoadMore`
const pagePath = (page: number) => {
  const query = listingPageSearch(props.dataSearch, page)

  return query ? `${route.path}?${query}` : route.path
}

const grid = useTemplateRef('grid')

// The view is held from the click, the page above can already be loaded by the time the route changes
const { hold } = useScrollAnchor(grid, () => props.products.map(product => product.id))
</script>

<template>
  <div>
    <div
      v-if="range && range.first > 1"
      class="mb-12 flex justify-center"
    >
      <UButton
        :to="pagePath(range.first - 1)"
        replace
        :loading="loadingPage === 'previous'"
        color="neutral"
        variant="soft"
        size="xl"
        :label="$t('pagination.previous')"
        class="min-w-60"
        @click="hold"
      />
    </div>

    <!-- Keeps the heading levels in order between the page title and the product titles -->
    <h2
      v-if="products.length"
      class="sr-only"
    >
      {{ $t('breadcrumb.products') }}
    </h2>

    <div
      v-if="products.length"
      ref="grid"
      class="grid grid-cols-2 gap-x-5 gap-y-12 transition-opacity lg:grid-cols-4"
      :class="{ 'opacity-50': loading }"
      :aria-busy="loading"
    >
      <!-- Each card hydrates as it scrolls into view, so a long grid doesn't hydrate in one task. The first four cards
      fill the screen of a phone, only the first two compete with the page for the bandwidth -->
      <LazyProductCard
        v-for="(product, index) in products"
        :key="product.id"
        hydrate-on-visible
        :product="product"
        :loading="index < 4 ? 'eager' : 'lazy'"
        :fetchpriority="index < 2 ? 'high' : undefined"
      />
    </div>

    <UEmpty
      v-else-if="!loading"
      :description="$t('collection.products.notFound')"
      :ui="{ root: 'py-24 sm:py-24 lg:py-24' }"
    />

    <div
      v-if="range && range.last < range.pageCount"
      class="mt-16 flex justify-center"
    >
      <UButton
        :to="pagePath(range.last + 1)"
        replace
        :loading="loadingPage === 'next'"
        color="neutral"
        variant="soft"
        size="xl"
        :label="$t('pagination.next')"
        class="min-w-60"
      />
    </div>
  </div>
</template>
