<script setup lang="ts">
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
