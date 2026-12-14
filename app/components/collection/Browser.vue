<script setup lang="ts">
const props = defineProps<{
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  sortOptions: SortOption[]
  /** The search term, whose result count the search page shows above the toolbar */
  term?: string
  /** The filters' counts and labels, see `useListing` */
  filters?: ListingFilterData
  /** The number of results when it is known, shown in the toolbar and the panel */
  count?: number
  /** The products on screen, which an agent reads after filtering */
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
  term: props.term,
  filters: props.filters
}))

const groups = useFilterGroups(props)

const { locale } = useI18n()
const localePath = useLocalePath()

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// The item an agent named. Filters and their values are case-sensitive, like options `Material` and `material`, so the
// exact name wins, and another case only names an item when no other item has that name in any case
const named = <T extends { label: string }>(items: T[], name: string) => {
  const exact = items.find(item => item.label === name)

  if (exact) return exact

  const matches = items.filter(item => same(item.label, name))

  if (matches.length > 1) throw new Error(`"${name}" could be ${matches.map(item => `"${item.label}"`).join(' or ')}: use the exact name.`)

  return matches[0]
}

const choices = computed(() => groups.value.filter(group => group.kind === 'values'))
const priceFilter = computed(() => groups.value.find(group => group.kind === 'price'))

// What an agent reads after filtering: the filters on offer with the applied ones, the sort and the products on screen
// with their discounts
const describe = () => {
  const { sort: sortParam, price } = { ...parseListingParams(props.dataSearch, props.sortOptions.map(option => option.value)), ...parseListingFilters(props.dataSearch) }

  return {
    count: props.count,
    // Each value with how many products it would leave
    filters: Object.fromEntries(choices.value.map(group => [group.label, group.values.map(value => ({
      value: value.label,
      ...value.count !== undefined && { products: value.count },
      ...value.applied && { applied: true }
    }))])),
    ...priceFilter.value && {
      price: {
        currency: props.filters?.currencyCode.toUpperCase(),
        ...(price.min !== undefined || price.max !== undefined) && { applied: price },
        ...props.filters?.facets?.price && { lowest: props.filters.facets.price.min, highest: props.filters.facets.price.max }
      }
    },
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

useAgentTool(defineAgentTool<{ filters?: Record<string, string[]>, minPrice?: number, maxPrice?: number, sort?: string }>({
  name: 'filter_products',
  description: 'Filter and sort the products on screen, like by type, color, size, tag, price or sale, and read them with their discounts and the filters on offer with their counts. Use when the user narrows down what they are looking for in a collection or in search results, or asks what is on sale.',
  inputSchema: {
    type: 'object',
    properties: {
      filters: {
        type: 'object',
        additionalProperties: { type: 'array', items: { type: 'string' } },
        description: 'The filters to apply, by the names on offer, replacing the current ones and the price, like {"Color": ["Green"]}. {} clears them.'
      },
      minPrice: { type: 'number', minimum: 0, description: 'The lowest price, in the currency on screen.' },
      maxPrice: { type: 'number', minimum: 0, description: 'The highest price, in the currency on screen.' },
      sort: { type: 'string', description: 'A sort option, like "Price, low to high".' }
    }
  },
  async execute({ filters, minPrice, maxPrice, sort }) {
    if (filters === undefined && minPrice === undefined && maxPrice === undefined && sort === undefined) return describe()

    // From the current query, so a change to the sort keeps the filters. A new filter or sort starts from the first page
    const params = new URLSearchParams(listingListSearch(search.value))

    if (filters) {
      for (const name of [...params.keys()]) {
        if (isFilterParam(name)) params.delete(name)
      }

      for (const [name, values] of Object.entries(filters)) {
        const group = named(choices.value, name)

        if (!group) {
          throw new Error(choices.value.length
            ? `"${name}" isn't a filter here. ${JSON.stringify(describe().filters)}`
            : 'This page has no filters to choose from, only sorting.')
        }

        for (const value of values) {
          const match = named(group.values, value)

          if (!match) throw new Error(`"${value}" isn't a value of ${group.label}: ${group.values.map(candidate => candidate.label).join(', ')}.`)

          params.append(match.name, match.value)
        }
      }
    }

    if ((minPrice !== undefined || maxPrice !== undefined) && !priceFilter.value) {
      throw new Error('This page has no price filter: no product has a price in this currency.')
    }

    for (const [name, value] of [[FILTER_PARAMS.priceMin, minPrice], [FILTER_PARAMS.priceMax, maxPrice]] as const) {
      if (value === undefined) continue

      if (!Number.isFinite(value) || value < 0) throw new Error(`The price must be a number from 0, not ${value}.`)

      params.set(name, String(value))
    }

    if (sort !== undefined) {
      const option = props.sortOptions.find(option => same(option.label, sort) || same(option.value, sort))

      if (!option) throw new Error(`"${sort}" isn't a sort option: ${props.sortOptions.map(option => option.label).join(', ')}.`)

      if (option.value === props.sortOptions[0]?.value) params.delete(LISTING_PARAMS.sort)
      else params.set(LISTING_PARAMS.sort, option.value)
    }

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
      :title="$t('filters.label')"
      :description="$t('filters.description')"
      :content="focus"
      :ui="{ content: 'sm:max-w-120' }"
    >
      <template #content>
        <CollectionPanel
          :id="form"
          v-bind="options"
          :count="count"
          @close="open = false"
        >
          <CollectionFilters
            :id="form"
            v-bind="options"
          />
        </CollectionPanel>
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
      >
        <CollectionFilters
          :id="`${form}-static`"
          v-bind="options"
        />
      </CollectionPanel>
    </aside>
  </div>
</template>
