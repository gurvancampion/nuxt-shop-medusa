<script setup lang="ts">
import type { LocationQuery } from 'vue-router'

import type { ProductFormOptionValue } from '~/utils/product-form'

const props = defineProps<{
  product: ProductFormFieldsFragment
  query?: LocationQuery
  /** Text options as a tile grid instead of full width cards, to fit the options modal */
  compact?: boolean
}>()

const form = useProductForm()
const localePath = useLocalePath()

const optionNames = computed(() => form.options.map(option => option.name))

type Option = typeof form.options[number]

// Long lists of short values like shoe sizes fit better in a grid than in full width cards
const kindOf = (option: Option): 'color' | 'image' | 'card' | 'tile' => {
  if (option.values.every(value => value.swatch?.color)) return 'color'
  if (option.values.every(value => value.swatch?.image?.previewImage?.url)) return 'image'

  const short = option.values.every(value => value.name.length <= 8)

  return short && (props.compact || option.values.length > 4) ? 'tile' : 'card'
}

// An option whose every value shows a different variant image is the one that changes the look, like a color
// without swatch data, so its cards and tiles lead with a small thumbnail of that variant
const hasImageChips = (option: Option) => option.values.length > 1
  && option.values.every(value => value.variant?.image?.url)
  && new Set(option.values.map(value => value.variant?.image?.url)).size === option.values.length

// Single value options still show when another option is choosable, so a "Material: Cotton" isn't lost
const choosable = computed(() => form.options.some(option => option.values.length > 1))

const options = computed(() => (choosable.value ? form.options : [])
  .map(option => ({
    ...option,
    kind: kindOf(option),
    selected: option.values.find(value => value.selected)?.name,
    chip: hasImageChips(option)
  })))

const to = (value: ProductFormOptionValue) =>
  productSelectionPath(localePath(`/products/${value.handle}`), value.selectedOptions, optionNames.value, props.query)
</script>

<template>
  <div
    v-if="options.length"
    class="flex flex-col gap-7"
  >
    <fieldset
      v-for="option in options"
      :key="option.name"
      class="min-w-0"
    >
      <legend class="mb-3.5 w-full text-center text-xl font-medium">
        {{ option.name }}
      </legend>

      <template v-if="option.kind === 'color' || option.kind === 'image'">
        <div class="flex flex-wrap justify-center gap-3">
          <ProductOptionValue
            v-for="value in option.values"
            :key="value.name"
            :option-name="option.name"
            :value="value"
            :kind="option.kind"
            :to="to(value)"
            :cross-product="value.handle !== props.product.handle"
            :replace="!!props.query"
          >
            <span
              v-if="option.kind === 'color'"
              class="absolute inset-0 rounded-full inset-ring inset-ring-inverted/12"
              :style="{ background: value.swatch?.color ?? undefined }"
            />

            <NuxtImg
              v-else
              :src="value.swatch?.image?.previewImage?.url ?? undefined"
              alt=""
              width="40"
              height="40"
              class="size-full object-cover"
            />
          </ProductOptionValue>
        </div>

        <p
          v-if="option.selected"
          class="mt-3.5 text-center text-sm text-muted"
        >
          {{ option.selected }}
        </p>
      </template>

      <div
        v-else
        :class="option.kind === 'tile' ? ['grid gap-2.5', option.chip ? 'grid-cols-3' : 'grid-cols-4'] : 'flex flex-col gap-2.5'"
      >
        <ProductOptionValue
          v-for="value in option.values"
          :key="value.name"
          :option-name="option.name"
          :value="value"
          :kind="option.kind"
          :to="to(value)"
          :cross-product="value.handle !== props.product.handle"
          :replace="!!props.query"
        >
          <span class="inline-flex min-w-0 items-center gap-2.5">
            <!-- Zoomed onto the middle of the photo, so the chip shows the fabric rather than a tiny product -->
            <span
              v-if="option.chip && value.variant?.image"
              class="relative size-5 shrink-0 overflow-hidden rounded-full bg-elevated after:absolute after:inset-0 after:rounded-full after:inset-ring after:inset-ring-inverted/12"
            >
              <NuxtImg
                :src="value.variant.image.url"
                alt=""
                width="80"
                height="80"
                class="size-full scale-300 object-cover"
              />
            </span>

            <span :class="{ 'line-through': !value.available }">{{ value.name }}</span>
          </span>

          <template v-if="option.kind === 'card'">
            <span
              v-if="value.exists && !value.available"
              class="text-sm text-muted"
              aria-hidden="true"
            >
              {{ $t('product.soldOut') }}
            </span>

            <ProductPrice
              v-else-if="value.variant"
              :price="value.variant.price"
              :compare-at-price="value.variant.compareAtPrice"
              class="font-normal text-muted"
            />
          </template>
        </ProductOptionValue>
      </div>
    </fieldset>
  </div>
</template>
