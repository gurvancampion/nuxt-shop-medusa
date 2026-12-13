<script setup lang="ts">
const props = defineProps<{
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  sortOptions: SortOption[]
  /** The search term, whose result count the search page shows above the toolbar */
  term?: string
  /** The number of results when it is known, shown in the toolbar and the panel */
  count?: number
  /** The products on screen, which an agent reads after sorting */
  products?: ProductCard[]
}>()

const search = useRouteSearch()
const navigate = useBrowseNavigate()

const form = useId()
const open = ref(false)
const focus = useDrawerFocus(open)
const drawer = useLazyDrawer(open)

const options = computed(() => ({
  sortOptions: props.sortOptions,
  dataSearch: props.dataSearch,
  term: props.term
}))

const { locale } = useI18n()
const localePath = useLocalePath()

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// What an agent reads after sorting: the sort and the products on screen with their discounts
const describe = () => {
  const sortParam = parseListingParams(props.dataSearch, props.sortOptions.map(option => option.value)).sort

  return {
    count: props.count,
    sort: props.sortOptions.find(option => option.value === sortParam)?.label,
    sortOptions: props.sortOptions.map(option => option.label),
    // The first ones on screen, enough to answer without filling the conversation after a few pages of load more
    onScreen: props.products?.length,
    products: props.products?.slice(0, 24).map(product => ({
      title: product.title,
      path: localePath(`/products/${product.handle}`),
      ...product.price && {
        price: `${product.priceRange ? 'from ' : ''}${formatMoney(product.price.amount, product.price.currencyCode, locale.value)}`
      },
      // A price range compares the cheapest prices of different variants, `list_discounts` reads each variant instead
      ...product.price && !product.priceRange && isDiscounted(product.price) && {
        compareAtPrice: formatMoney(product.price.originalAmount, product.price.currencyCode, locale.value),
        discount: `${discountPercentage(product.price)}%`
      },
      available: product.availability === 'available'
    }))
  }
}

// Filters join the sort here with the filter panel
useAgentTool(defineAgentTool<{ sort?: string }>({
  name: 'filter_products',
  description: 'Sort the products on screen, like by price or date, and read them with their discounts. Use when the user wants the products of a collection or of search results in another order, or asks what is on sale.',
  inputSchema: {
    type: 'object',
    properties: {
      sort: { type: 'string', description: 'A sort option, like "Price, low to high".' }
    }
  },
  async execute({ sort }) {
    if (sort === undefined) return describe()

    const option = props.sortOptions.find(option => same(option.label, sort) || same(option.value, sort))

    if (!option) throw new Error(`"${sort}" isn't a sort option: ${props.sortOptions.map(option => option.label).join(', ')}.`)

    // From the current query, so a change to the sort keeps the rest. A new sort starts from the first page
    const params = new URLSearchParams(listingListSearch(search.value))

    if (option.value === props.sortOptions[0]?.value) params.delete(LISTING_PARAMS.sort)
    else params.set(LISTING_PARAMS.sort, option.value)

    await navigate(params.toString())
    await until(() => props.dataSearch === search.value, 10000)

    return describe()
  }
}))
</script>

<template>
  <div>
    <CollectionToolbar
      v-bind="options"
      controls="filters"
      :count="count"
      :expanded="open"
      :class="{ 'border-t border-default': term }"
      @open="open = true"
    />

    <slot />

    <component
      :is="drawer"
      v-if="drawer"
      v-model:open="open"
      direction="right"
      :handle="false"
      :title="$t('sort.label')"
      :description="$t('sort.description')"
      :content="focus"
      :ui="{ content: 'sm:max-w-120' }"
    >
      <template #content>
        <CollectionPanel
          :id="form"
          v-bind="options"
          :count="count"
          @close="open = false"
        />
      </template>
    </component>

    <!-- Without JavaScript the toolbar button links here and `:target` shows the same panel -->
    <aside
      id="filters"
      class="fixed inset-y-0 end-0 z-50 hidden w-full flex-col shadow-[0_0_0_100vmax_color-mix(in_oklab,var(--ui-bg-inverted)_42%,transparent)] noscript:target:flex sm:max-w-120"
    >
      <CollectionPanel
        :id="`${form}-static`"
        v-bind="options"
        :count="count"
        noscript
      />
    </aside>
  </div>
</template>
