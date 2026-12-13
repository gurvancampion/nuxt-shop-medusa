<script setup lang="ts">
const props = defineProps<{
  optionId: string
  value: ProductFormValue
  kind: 'color' | 'card' | 'tile'
  /** The URL of the choice, see `ProductOptionGroup`. Without it the value is a button */
  to?: string
}>()

const form = useProductForm()
const { t } = useI18n()

const shape = computed(() => ({
  color: 'size-10 rounded-full',
  card: 'h-12 w-full justify-between px-5 rounded-md text-[15px] text-highlighted',
  tile: 'h-12 w-full justify-center px-1.5 rounded-md text-sm whitespace-nowrap text-highlighted'
})[props.kind])

const swatch = computed(() => props.kind === 'color')

// Swatches show a 2px ring 3px away from the edge when selected, cards an inset 2px ring
const state = computed(() => {
  if (swatch.value) {
    return props.value.selected
      ? 'ring-2 ring-inverted ring-offset-3 ring-offset-bg'
      : ''
  }

  return props.value.selected
    ? 'ring-2 ring-inset ring-inverted font-medium'
    : 'ring ring-inset ring-accented hover:ring-inverted/45'
})

// Sold out, or without a price in the market: either way it can't be bought
const reason = computed(() => {
  if (!props.value.unavailable) return undefined

  return props.value.unavailable === 'sold-out' ? t('product.soldOut') : t('product.unavailable')
})

const label = computed(() => {
  if (!swatch.value) return undefined

  return reason.value ? `${props.value.name}, ${reason.value}` : props.value.name
})

const choose = () => form.select({ [props.optionId]: props.value.id })

// A plain click chooses on the page, which then updates its URL. The others open the link like any link, in a new tab
// for instance
const select = (event: MouseEvent) => {
  const anchor = event.currentTarget

  if (
    event.defaultPrevented
    || event.button !== 0
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
    || !(anchor instanceof HTMLAnchorElement)
    || (anchor.target !== '' && anchor.target.toLowerCase() !== '_self')
    || anchor.hasAttribute('download')
  ) return

  event.preventDefault()

  choose()
}
</script>

<template>
  <!-- No variant has this value with the values chosen for the other options -->
  <button
    v-if="!props.value.exists"
    type="button"
    class="relative inline-flex cursor-not-allowed items-center opacity-30"
    :class="[shape, state]"
    :aria-label="label"
    disabled
  >
    <slot />
  </button>

  <!-- Prefetched on hover or focus like any other link, `custom` leaves it to the slot -->
  <NuxtLink
    v-else-if="props.to"
    v-slot="{ href, prefetch, shouldPrefetch }"
    :to="props.to"
    custom
  >
    <a
      :href="href ?? undefined"
      class="relative inline-flex items-center transition-shadow duration-200 outline-primary/25 focus-visible:outline-3"
      :class="[shape, state, { 'opacity-40': reason }]"
      :aria-label="label"
      :aria-current="props.value.selected ? 'true' : undefined"
      @pointerenter="shouldPrefetch('interaction') && prefetch()"
      @focus="shouldPrefetch('interaction') && prefetch()"
      @click="select"
    >
      <slot />

      <span
        v-if="reason && !swatch"
        class="sr-only"
      >
        {{ reason }}
      </span>
    </a>
  </NuxtLink>

  <button
    v-else
    type="button"
    class="relative inline-flex items-center transition-shadow duration-200 outline-primary/25 focus-visible:outline-3"
    :class="[shape, state, { 'opacity-40': reason }]"
    :aria-label="label"
    :aria-pressed="props.value.selected"
    @click="choose"
  >
    <slot />

    <span
      v-if="reason && !swatch"
      class="sr-only"
    >
      {{ reason }}
    </span>
  </button>
</template>
