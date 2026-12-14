<script setup lang="ts">
// The filter groups of the panel's form, see `CollectionPanel`: each value is a checkbox of the GET form, the price two
// number fields. Every change submits the form, so with JavaScript the listing follows each click, and without it the
// Apply button sends them all
const props = defineProps<{
  /** The form's id, which the ids inside it start with */
  id: string
  /** The URL query the products on screen were loaded with */
  dataSearch: string
  sortOptions: SortOption[]
  term?: string
  filters?: ListingFilterData
}>()

const PRICE_SUBMIT_DELAY = 350

const search = useRouteSearch()
const { locale } = useI18n()

const { loading } = useBrowseState(props)
const groups = useFilterGroups(props)
const money = useFilterMoney(() => props.filters?.currencyCode)

const toggle = (event: Event) => (event.target as HTMLInputElement).form?.requestSubmit()

const currencyCode = computed(() => props.filters?.currencyCode.toUpperCase())
const symbol = computed(() => props.filters ? currencySymbol(props.filters.currencyCode, locale.value) : undefined)

// The URL's own price as soon as it changes, like the checkboxes
const activePrice = computed(() => parseListingFilters(search.value).price)

// The catalog's lowest and highest price, with every other filter, as the fields' hints
const bounds = computed(() => props.filters?.facets?.price)
const hints = computed(() => bounds.value && {
  min: String(Math.floor(bounds.value.min)),
  max: String(Math.ceil(bounds.value.max))
})

const price = reactive<{ min?: number | string, max?: number | string }>({
  min: activePrice.value.min,
  max: activePrice.value.max
})

// The first two groups start open like on the board, and so does any group with an applied filter
const expanded = new Set(groups.value
  .filter((group, index) => index < 2 || group.applied)
  .map(group => group.key))

let timer: ReturnType<typeof setTimeout> | undefined

const cancel = () => clearTimeout(timer)

// The price waits for the shopper to stop typing, and a submit in the meantime, like Apply, sends it already
const schedule = (event: Event) => {
  const form = (event.target as HTMLInputElement).form

  cancel()

  form?.addEventListener('submit', cancel, { once: true })
  timer = setTimeout(() => form?.isConnected && form.requestSubmit(), PRICE_SUBMIT_DELAY)
}

const matches = (draft: number | string | undefined, value?: number) =>
  value === undefined ? draft === undefined || draft === '' : draft !== '' && Number(draft) === value

watch(() => [activePrice.value.min, activePrice.value.max] as const, ([min, max]) => {
  if (matches(price.min, min) && matches(price.max, max)) return

  cancel()

  price.min = min
  price.max = max
}, { flush: 'sync' })

onBeforeUnmount(cancel)

const summary = 'flex h-18 cursor-pointer list-none items-center justify-between gap-4 px-8 text-[15px] font-medium transition-colors hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden'
const priceInput = { base: 'h-12 text-[15px] ring-accented' }
const control = 'size-5 shrink-0 cursor-pointer appearance-none border border-(--ui-text-dimmed) transition-colors checked:border-inverted focus-visible:outline-3'
</script>

<template>
  <details
    v-for="group in groups"
    :key="group.key"
    class="group border-b border-default"
    :open="expanded.has(group.key)"
  >
    <summary :class="summary">
      <span>
        {{ group.label }}

        <span
          v-if="group.applied"
          class="ms-1 font-normal text-muted"
        >({{ group.applied }})</span>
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
        {{ group.label }}
      </legend>

      <template v-if="group.kind === 'price'">
        <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <UInput
            v-model="price.min"
            data-vaul-no-drag
            type="number"
            :name="FILTER_PARAMS.priceMin"
            min="0"
            step="any"
            inputmode="decimal"
            variant="outline"
            size="xl"
            :placeholder="hints?.min"
            :aria-label="$t('filters.price.minimum', { currency: currencyCode })"
            :aria-describedby="bounds ? `${id}-price-bounds` : undefined"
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
            :name="FILTER_PARAMS.priceMax"
            min="0"
            step="any"
            inputmode="decimal"
            variant="outline"
            size="xl"
            :placeholder="hints?.max"
            :aria-label="$t('filters.price.maximum', { currency: currencyCode })"
            :aria-describedby="bounds ? `${id}-price-bounds` : undefined"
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

        <p
          v-if="bounds"
          :id="`${id}-price-bounds`"
          class="mt-3 text-[13px] text-muted"
        >
          {{ $t('filters.price.bounds', { min: money(Math.floor(bounds.min)), max: money(Math.ceil(bounds.max)) }) }}
        </p>
      </template>

      <div
        v-else
        class="flex flex-col gap-1"
      >
        <label
          v-for="value in group.values"
          :key="value.value"
          class="flex h-11 cursor-pointer items-center gap-3.5 text-[15px]"
        >
          <span class="relative grid shrink-0 place-items-center">
            <input
              type="checkbox"
              :name="value.name"
              :value="value.value"
              :checked="value.applied"
              :class="[control, 'peer rounded-[5px] checked:bg-inverted']"
              @change="toggle"
            >

            <UIcon
              name="i-lucide-check"
              class="pointer-events-none absolute size-3 text-inverted opacity-0 peer-checked:opacity-100"
            />
          </span>

          <span
            v-if="value.swatch"
            class="size-4 shrink-0 rounded-full ring ring-inset ring-inverted/10"
            :style="{ background: value.swatch }"
            aria-hidden="true"
          />

          <span class="flex-1">{{ value.label }}</span>

          <span
            v-if="value.count !== undefined"
            class="text-[13px] text-muted"
          >{{ value.count }}</span>
        </label>
      </div>
    </fieldset>
  </details>
</template>
