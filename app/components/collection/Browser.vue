<script setup lang="ts">
import { formatMoney, isFilterInputActive, parseCollectionParams } from '@shopify/hydrogen'
import { CollectionProvider } from '@shopify/hydrogen/vue'

const props = defineProps<{
  handle: string
  dataSearch: string
  filters: FilterFieldsFragment[]
  currencyCode?: string
  sortOptions: Array<{ label: string, value: string }>
  defaultSort: string
  /** The search term, whose result count the search page shows above the toolbar */
  term?: string
  /** The number of results when it is known, shown in the toolbar and the filters drawer */
  count?: number
  /** The products on screen, which an agent reads after filtering */
  products?: ProductFieldsFragment[]
}>()

const route = useRoute()
const search = useRouteSearch()

const form = useId()
const open = ref(false)
const focus = useDrawerFocus(open)
const drawer = useLazyDrawer(open)

const options = computed(() => ({
  filters: props.filters,
  currencyCode: props.currencyCode,
  sortOptions: props.sortOptions,
  defaultSort: props.defaultSort,
  term: props.term
}))

const navigate = (next: string) => navigateTo(`${route.path}${next}`, { replace: search.value.length > 0 })

const { locale } = useI18n()
const localePath = useLocalePath()

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

const choices = computed(() => props.filters.filter(filter => filter.type !== 'PRICE_RANGE'))

// What an agent reads after filtering: the filters on offer with the applied ones, the sort and the products on screen
// with their discounts
const describe = () => {
  const { filters: applied } = parseCollectionParams(new URLSearchParams(props.dataSearch))
  const sortParam = new URLSearchParams(props.dataSearch).get('sort_by') ?? props.defaultSort

  return {
    count: props.count,
    filters: Object.fromEntries(choices.value.map(filter => [filter.label, filter.values
      .filter(value => value.count > 0 || isFilterInputActive(applied, value.input))
      .map(value => isFilterInputActive(applied, value.input) ? `${value.label} (applied)` : value.label)])),
    price: applied.find(filter => filter.price)?.price,
    sort: props.sortOptions.find(option => option.value === sortParam)?.label,
    sortOptions: props.sortOptions.map(option => option.label),
    // The first ones on screen, enough to answer without filling the conversation after a few pages of load more
    onScreen: props.products?.length,
    products: props.products?.slice(0, 24).map((product) => {
      const price = displayPrice(product)
      // A price range compares the cheapest prices of different variants, `list_discounts` reads each variant instead
      const compareAtPrice = hasPriceRange(product) ? undefined : displayCompareAtPrice(product)

      return {
        title: product.title,
        path: localePath(`/products/${product.handle}`),
        price: `${hasPriceRange(product) ? 'from ' : ''}${formatMoney(price, { locale: locale.value })}`,
        ...compareAtPrice && {
          compareAtPrice: formatMoney(compareAtPrice, { locale: locale.value }).toString(),
          discount: `${discountPercentage(price, compareAtPrice)}%`
        },
        available: !isSoldOut(product)
      }
    })
  }
}

useAgentTool(defineAgentTool<{ filters?: Record<string, string[]>, minPrice?: number, maxPrice?: number, sort?: string }>({
  name: 'filter_products',
  description: 'Filter and sort the products on screen, like by color, size, availability or price, and read them with their discounts and the filters on offer. Use when the user narrows down what they are looking for in a collection or in search results, or asks what is on sale.',
  inputSchema: {
    type: 'object',
    properties: {
      filters: {
        type: 'object',
        additionalProperties: { type: 'array', items: { type: 'string' } },
        description: 'The filters to apply, replacing the current ones and the price, like {"Color": ["Green"]}. {} clears them.'
      },
      minPrice: { type: 'number', minimum: 0, description: 'The lowest price, in the currency on screen.' },
      maxPrice: { type: 'number', minimum: 0, description: 'The highest price, in the currency on screen.' },
      sort: { type: 'string', description: 'A sort option, like "Price, low to high".' }
    }
  },
  async execute({ filters, minPrice, maxPrice, sort }) {
    if (filters === undefined && minPrice === undefined && maxPrice === undefined && sort === undefined) return describe()

    // From the current query, so a change to the sort keeps the filters. A new page of results starts over
    const params = new URLSearchParams(search.value)

    params.delete('after')
    params.delete('before')

    if (filters) {
      for (const name of [...params.keys()]) {
        if (name.startsWith('filter.')) params.delete(name)
      }

      for (const [name, values] of Object.entries(filters)) {
        const filter = choices.value.find(filter => same(filter.label, name))

        if (!filter) {
          throw new Error(choices.value.length
            ? `"${name}" isn't a filter here. ${JSON.stringify(describe().filters)}`
            : 'This page has no filters, only sorting. A collection or a search has them.')
        }

        for (const value of values) {
          const param = filterParam(filter.values.find(candidate => same(candidate.label, value))?.input ?? '')

          if (!param) throw new Error(`"${value}" isn't a value of ${filter.label}: ${filter.values.map(candidate => candidate.label).join(', ')}.`)

          params.append(param.name, param.value)
        }
      }
    }

    if ((minPrice !== undefined || maxPrice !== undefined) && !props.filters.some(filter => filter.type === 'PRICE_RANGE')) {
      throw new Error('This page has no price filter. A collection or a search has one.')
    }

    for (const [name, value] of [['filter.v.price.gte', minPrice], ['filter.v.price.lte', maxPrice]] as const) {
      if (value !== undefined) params.set(name, String(value))
    }

    if (sort !== undefined) {
      const option = props.sortOptions.find(option => same(option.label, sort) || same(option.value, sort))

      if (!option) throw new Error(`"${sort}" isn't a sort option: ${props.sortOptions.map(option => option.label).join(', ')}.`)

      if (option.value === props.defaultSort) params.delete('sort_by')
      else params.set('sort_by', option.value)
    }

    await navigate(params.size ? `?${params}` : '')
    await until(() => props.dataSearch === search.value, 10000)

    return describe()
  }
}))
</script>

<template>
  <CollectionProvider
    :data="{ handle, dataSearch }"
    :url-search="search"
    @change="navigate"
  >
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
        <CollectionFilters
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
      <CollectionFilters
        :id="`${form}-static`"
        v-bind="options"
        :count="count"
        noscript
      />
    </aside>
  </CollectionProvider>
</template>
