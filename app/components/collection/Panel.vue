<script setup lang="ts">
// The drawer's form, a plain GET form on the page's URL: without JavaScript it reloads the page with the new query, with
// JavaScript the router opens the same URL, see `useBrowseForm`. It holds the applied filters, the sort, and the filter
// groups in its slot, see `CollectionFilters`
const props = defineProps<{
  id: string
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  sortOptions: SortOption[]
  term?: string
  filters?: ListingFilterData
  count?: number
  /** Renders the panel opened through `:target` when JavaScript is off, so it closes with a link instead of an event */
  noscript?: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const route = useRoute()

const { sort, defaultSort, loading, chips, clearPath } = useBrowseState(props)
const submitForm = useBrowseForm({ defaultSort: () => defaultSort.value })

const submit = (event: Event) => (event.target as HTMLInputElement).form?.requestSubmit()

// A fragment that matches nothing ends `:target` without reloading the page or scrolling it
const dismiss = computed(() => ({ path: route.path, query: route.query, hash: '#close' }))

const close = () => {
  if (!props.noscript) emit('close')
}

// Every change already submits the form, so the Apply button only has to close the drawer
const onSubmit = async (event: SubmitEvent) => {
  const submitter = event.submitter

  await submitForm(event)

  if (submitter) close()
}

const summary = 'flex h-18 cursor-pointer list-none items-center justify-between gap-4 px-8 text-[15px] font-medium transition-colors hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden'
const control = 'size-5 shrink-0 cursor-pointer appearance-none border border-(--ui-text-dimmed) transition-colors checked:border-inverted focus-visible:outline-3'
</script>

<template>
  <form
    :id="id"
    method="get"
    :action="route.path"
    :aria-labelledby="`${id}-title`"
    class="flex size-full min-h-0 flex-col bg-default"
    @submit="onSubmit"
  >
    <input
      v-if="term"
      type="hidden"
      :name="LISTING_PARAMS.term"
      :value="term"
    >

    <!-- A transparent border like the cart header, so both drawers line up with the site header -->
    <div class="flex h-(--ui-header-height) shrink-0 items-center gap-4 border-b border-transparent px-8">
      <h2
        :id="`${id}-title`"
        class="flex-1 text-xl font-medium"
      >
        {{ $t('filters.label') }}
      </h2>

      <ULink
        v-if="chips.length"
        :to="clearPath"
        class="text-sm font-medium text-highlighted link-underline"
      >
        {{ $t('filters.clear') }}
      </ULink>

      <UButton
        :to="noscript ? dismiss : undefined"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        square
        class="-me-2"
        :aria-label="$t('filters.close')"
        @click="close"
      />
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <section
        v-if="chips.length"
        :aria-labelledby="`${id}-applied`"
        class="border-b border-default px-8 py-6"
      >
        <h3
          :id="`${id}-applied`"
          class="mb-3.5 text-[15px] font-medium"
        >
          {{ $t('filters.applied') }}
        </h3>

        <div class="flex flex-wrap gap-2">
          <CollectionChip
            v-for="chip in chips"
            :key="chip.key"
            :chip="chip"
            icon="i-lucide-x"
          />
        </div>
      </section>

      <details
        class="group border-b border-default"
        open
      >
        <summary :class="summary">
          {{ $t('sort.label') }}

          <UIcon
            name="i-lucide-chevron-down"
            class="size-4.5 shrink-0 transition-transform duration-250 group-open:rotate-180"
          />
        </summary>

        <fieldset
          class="flex flex-col gap-1 px-8 pb-7"
          :aria-busy="loading"
        >
          <legend class="sr-only">
            {{ $t('sort.label') }}
          </legend>

          <label
            v-for="option in sortOptions"
            :key="option.value"
            class="flex h-11 cursor-pointer items-center gap-3.5 text-[15px]"
          >
            <input
              type="radio"
              :name="LISTING_PARAMS.sort"
              :value="option.value"
              :checked="option.value === sort"
              :class="[control, 'rounded-full checked:border-6']"
              @change="submit"
            >

            {{ option.label }}
          </label>
        </fieldset>
      </details>

      <!-- The filter groups -->
      <slot />
    </div>

    <div class="shrink-0 border-t border-default px-8 pt-5 pb-7">
      <p
        v-if="count !== undefined"
        role="status"
        class="mb-3.5 text-sm text-muted"
      >
        {{ $t('collection.results', { count }, count) }}
      </p>

      <UButton
        type="submit"
        size="xl"
        block
        trailing-icon="i-lucide-arrow-right"
        :label="$t('filters.apply')"
        class="h-12 justify-between px-5 text-[15px]"
      />
    </div>
  </form>
</template>
