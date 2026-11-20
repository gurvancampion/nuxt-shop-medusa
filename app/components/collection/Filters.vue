<script setup lang="ts">
import type { ProductFilter } from '@shopify/hydrogen'

import { formatMoney, isFilterInputActive, serializeCollectionParams } from '@shopify/hydrogen'
import { useCollectionForm } from '@shopify/hydrogen/vue'

const props = defineProps<{
  id: string
  filters: FilterFieldsFragment[]
  currencyCode?: string
  sortOptions: Array<{ label: string, value: string }>
  defaultSort: string
  term?: string
  count?: number
  /** Renders the panel opened through `:target` when JavaScript is off, so it closes with a link instead of an event */
  noscript?: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const PRICE_SUBMIT_DELAY = 350

const route = useRoute()
const { locale } = useI18n()

const { state, sort, chips, clearPath } = useBrowseState(props)
const { formProps } = useCollectionForm()

const loading = computed(() => state.value.status === 'loading')

const toParam = (input: string) => {
  try {
    const [entry] = serializeCollectionParams({ filters: [JSON.parse(input) as ProductFilter], sortKey: undefined, reverse: false })

    return entry && { name: entry[0], value: entry[1] }
  } catch {
    return undefined
  }
}

const groups = computed(() => props.filters.map((filter) => {
  const values = filter.values
    .map(value => ({ ...value, param: toParam(value.input), active: isFilterInputActive(state.value.filters, value.input) }))
    .filter(value => value.param && (value.count > 0 || value.active))

  return { ...filter, values, active: values.filter(value => value.active).length }
}).filter(filter => filter.type === 'PRICE_RANGE' || filter.values.length > 0))

const isExclusive = (filter: FilterFieldsFragment, name?: string) => filter.type === 'BOOLEAN' || name === 'filter.v.availability'

const submit = (event: Event) => (event.target as HTMLInputElement).form?.requestSubmit()

const toggle = (event: Event, exclusive: boolean) => {
  const input = event.target as HTMLInputElement

  if (exclusive && input.checked) {
    for (const element of input.form?.elements ?? []) {
      if (element instanceof HTMLInputElement && element !== input && element.name === input.name) element.checked = false
    }
  }

  input.form?.requestSubmit()
}

const symbol = computed(() => props.currencyCode
  ? formatMoney({ amount: '0', currencyCode: props.currencyCode }, { locale: locale.value }).currencyNarrowSymbol
  : undefined)

const activePrice = computed(() => state.value.filters.find(filter => filter.price)?.price)

const price = reactive<{ min?: number | string, max?: number | string }>({
  min: activePrice.value?.min ?? undefined,
  max: activePrice.value?.max ?? undefined
})

// The first two groups start open like on the board, and so does any group with an applied filter
const expanded = new Set(groups.value
  .filter((filter, index) => index < 2 || filter.active || (filter.type === 'PRICE_RANGE' && activePrice.value))
  .map(filter => filter.id))

let timer: ReturnType<typeof setTimeout> | undefined

const cancel = () => clearTimeout(timer)

const schedule = (event: Event) => {
  const form = (event.target as HTMLInputElement).form

  cancel()

  timer = setTimeout(() => form?.isConnected && form.requestSubmit(), PRICE_SUBMIT_DELAY)
}

const matches = (draft: number | string | undefined, value?: number | null) =>
  value === undefined || value === null ? draft === undefined || draft === '' : draft !== '' && Number(draft) === value

watch(() => [activePrice.value?.min, activePrice.value?.max] as const, ([min, max]) => {
  if (matches(price.min, min) && matches(price.max, max)) return

  cancel()

  price.min = min ?? undefined
  price.max = max ?? undefined
}, { flush: 'sync' })

onBeforeUnmount(cancel)

// A fragment that matches nothing ends `:target` without reloading the page or scrolling it
const dismiss = computed(() => ({ path: route.path, query: route.query, hash: '#close' }))

const close = () => {
  if (!props.noscript) emit('close')
}

// Every change already submits the form, so the Apply button only has to close the drawer
const afterSubmit = (event: SubmitEvent) => {
  if (event.submitter) close()
}

const summary = 'flex h-18 cursor-pointer list-none items-center justify-between gap-4 px-8 text-[15px] font-medium transition-colors hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden'
const priceInput = { base: 'h-12 text-[15px] ring-accented' }
const control = 'size-5 shrink-0 cursor-pointer appearance-none border border-(--ui-text-dimmed) transition-colors checked:border-inverted focus-visible:outline-3'
</script>

<template>
  <form
    :id="id"
    v-bind="formProps({ beforeSubmit: cancel, afterSubmit })"
    method="get"
    :action="route.path"
    :aria-labelledby="`${id}-title`"
    class="flex size-full min-h-0 flex-col bg-default"
  >
    <input
      v-if="term"
      type="hidden"
      name="q"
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
              name="sort_by"
              :value="option.value"
              :checked="option.value === sort"
              :class="[control, 'rounded-full checked:border-6']"
              @change="submit"
            >

            {{ option.label }}
          </label>
        </fieldset>
      </details>

      <details
        v-for="filter in groups"
        :key="filter.id"
        class="group border-b border-default"
        :open="expanded.has(filter.id)"
      >
        <summary :class="summary">
          <span>
            {{ filter.label }}

            <span
              v-if="filter.active"
              class="ms-1 font-normal text-muted"
            >({{ filter.active }})</span>
          </span>

          <UIcon
            name="i-lucide-chevron-down"
            class="size-4.5 shrink-0 transition-transform duration-250 group-open:rotate-180"
          />
        </summary>

        <fieldset
          class="px-8 pb-7 transition-opacity"
          :class="{ 'opacity-60': loading }"
          :aria-busy="loading"
        >
          <legend class="sr-only">
            {{ filter.label }}
          </legend>

          <div
            v-if="filter.type === 'PRICE_RANGE'"
            class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3"
          >
            <UInput
              v-model="price.min"
              data-vaul-no-drag
              type="number"
              name="filter.v.price.gte"
              min="0"
              step="any"
              inputmode="decimal"
              variant="outline"
              size="xl"
              :aria-label="$t('filters.price.minimum', { currency: currencyCode })"
              :ui="priceInput"
              @input="schedule"
            >
              <template
                v-if="symbol"
                #leading
              >
                <span
                  aria-hidden="true"
                  class="text-muted"
                >{{ symbol }}</span>
              </template>
            </UInput>

            <span
              aria-hidden="true"
              class="text-muted"
            >{{ $t('price.to') }}</span>

            <UInput
              v-model="price.max"
              data-vaul-no-drag
              type="number"
              name="filter.v.price.lte"
              min="0"
              step="any"
              inputmode="decimal"
              variant="outline"
              size="xl"
              :aria-label="$t('filters.price.maximum', { currency: currencyCode })"
              :ui="priceInput"
              @input="schedule"
            >
              <template
                v-if="symbol"
                #leading
              >
                <span
                  aria-hidden="true"
                  class="text-muted"
                >{{ symbol }}</span>
              </template>
            </UInput>
          </div>

          <div
            v-else
            class="flex flex-col gap-1"
          >
            <label
              v-for="value in filter.values"
              :key="value.id"
              class="flex h-11 cursor-pointer items-center gap-3.5 text-[15px]"
            >
              <span class="relative grid shrink-0 place-items-center">
                <input
                  type="checkbox"
                  :name="value.param?.name"
                  :value="value.param?.value"
                  :checked="value.active"
                  :class="[control, 'peer rounded-[5px] checked:bg-inverted']"
                  @change="toggle($event, isExclusive(filter, value.param?.name))"
                >

                <UIcon
                  name="i-lucide-check"
                  class="pointer-events-none absolute size-3 text-inverted opacity-0 peer-checked:opacity-100"
                />
              </span>

              <span
                v-if="value.swatch?.color"
                class="size-4 shrink-0 rounded-full ring ring-inset ring-inverted/10"
                :style="{ backgroundColor: value.swatch.color }"
                aria-hidden="true"
              />

              <span class="flex-1">{{ value.label }}</span>

              <span class="text-[13px] text-muted">{{ value.count }}</span>
            </label>
          </div>
        </fieldset>
      </details>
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
