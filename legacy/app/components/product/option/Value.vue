<script setup lang="ts">
import type { ProductFormOptionValue } from '~/utils/product-form'

const props = defineProps<{
  optionName: string
  value: ProductFormOptionValue
  kind: 'color' | 'image' | 'card' | 'tile'
  to: string
  crossProduct: boolean
  replace?: boolean
}>()

const form = useProductForm()

const shape = computed(() => ({
  color: 'size-10 rounded-full',
  image: 'size-10 rounded-full overflow-hidden',
  card: 'h-12 w-full justify-between px-5 rounded-md text-[15px] text-highlighted',
  tile: 'h-12 w-full justify-center px-1.5 rounded-md text-sm whitespace-nowrap text-highlighted'
})[props.kind])

const swatch = computed(() => props.kind === 'color' || props.kind === 'image')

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

const label = computed(() => {
  if (!swatch.value) return undefined

  return props.value.exists && !props.value.available ? `${props.value.name}, ${$t('product.soldOut')}` : props.value.name
})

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

  form.register('optionValue', { optionName: props.optionName, value: props.value.name }).onClick()
}
</script>

<template>
  <NuxtLink
    v-if="props.crossProduct"
    :to="props.to"
    class="relative inline-flex items-center transition-shadow duration-200 outline-primary/25 focus-visible:outline-3"
    :class="[shape, state, { 'opacity-40': !props.value.available }]"
    :aria-label="label"
    :replace="props.replace"
  >
    <slot />

    <span
      v-if="!props.value.available"
      class="sr-only"
    >
      {{ $t('product.soldOut') }}
    </span>
  </NuxtLink>

  <button
    v-else-if="!props.value.exists"
    type="button"
    class="relative inline-flex items-center opacity-30 cursor-not-allowed"
    :class="[shape, state]"
    :aria-label="label"
    :aria-pressed="props.value.selected"
    disabled
  >
    <slot />
  </button>

  <!-- Prefetched on hover or focus like any other link, `custom` leaves it to the slot -->
  <NuxtLink
    v-else
    v-slot="{ href, prefetch, shouldPrefetch }"
    :to="props.to"
    custom
  >
    <a
      :href="href ?? undefined"
      class="relative inline-flex items-center transition-shadow duration-200 outline-primary/25 focus-visible:outline-3"
      :class="[shape, state, { 'opacity-40': !props.value.available }]"
      :aria-label="label"
      :aria-current="props.value.selected ? 'true' : undefined"
      @pointerenter="shouldPrefetch('interaction') && prefetch()"
      @focus="shouldPrefetch('interaction') && prefetch()"
      @click="select"
    >
      <slot />

      <span
        v-if="!props.value.available"
        class="sr-only"
      >
        {{ $t('product.soldOut') }}
      </span>
    </a>
  </NuxtLink>
</template>
