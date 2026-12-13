<script setup lang="ts">
const props = defineProps<{
  /**
   * The URL each value leads to, for a link that works without JavaScript and loads ahead on hover. Without it the
   * values are buttons, like in the choose options modal
   */
  to?: (selectedOptions: SelectedOption[]) => string
  /** Text options as a tile grid instead of full width cards, to fit the options modal */
  compact?: boolean
}>()

const form = useProductForm()
const swatchOf = useSwatch()

type Option = ProductFormOption

// Colours show as swatches when the app config's `store.swatches` has every one of the option's values. Long lists of
// short values like shoe sizes fit better in a grid than in full width cards
const kindOf = (option: Option): 'color' | 'card' | 'tile' => {
  if (option.values.every(value => swatchOf(value.name))) return 'color'

  const short = option.values.every(value => value.name.length <= 8)

  return short && (props.compact || option.values.length > 4) ? 'tile' : 'card'
}

// An option whose every value shows a different variant image is the one that changes the look, like a colour missing
// from the swatches, so its cards and tiles lead with a small thumbnail of that variant
const hasImageChips = (option: Option) => option.values.length > 1
  && option.values.every(value => value.image)
  && new Set(option.values.map(value => value.image)).size === option.values.length

// Single value options still show when another option is choosable, so a "Material: Cotton" isn't lost
const options = computed(() => (form.choosable.value.length ? form.options.value : [])
  .map(option => ({
    ...option,
    kind: kindOf(option),
    selected: option.values.find(value => value.selected)?.name,
    chip: hasImageChips(option)
  })))
</script>

<template>
  <div
    v-if="options.length"
    class="flex flex-col gap-7"
  >
    <fieldset
      v-for="option in options"
      :key="option.id"
      class="min-w-0"
    >
      <legend class="mb-3.5 w-full text-center text-xl font-medium">
        {{ option.name }}
      </legend>

      <template v-if="option.kind === 'color'">
        <div class="flex flex-wrap justify-center gap-3">
          <ProductOptionValue
            v-for="value in option.values"
            :key="value.id"
            :option-id="option.id"
            :value="value"
            kind="color"
            :to="props.to?.(value.selectedOptions)"
          >
            <span
              class="absolute inset-0 rounded-full inset-ring inset-ring-inverted/12"
              :style="{ background: swatchOf(value.name) }"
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
          :key="value.id"
          :option-id="option.id"
          :value="value"
          :kind="option.kind"
          :to="props.to?.(value.selectedOptions)"
        >
          <span class="inline-flex min-w-0 items-center gap-2.5">
            <!-- Zoomed onto the middle of the photo, so the chip shows the fabric rather than a tiny product -->
            <span
              v-if="option.chip && value.image"
              class="relative size-5 shrink-0 overflow-hidden rounded-full bg-elevated after:absolute after:inset-0 after:rounded-full after:inset-ring after:inset-ring-inverted/12"
            >
              <NuxtImg
                :src="value.image"
                alt=""
                width="80"
                height="80"
                class="size-full scale-300 object-cover"
              />
            </span>

            <span :class="{ 'line-through': value.unavailable }">{{ value.name }}</span>
          </span>

          <template v-if="option.kind === 'card'">
            <span
              v-if="value.exists && value.unavailable"
              class="text-sm text-muted"
              aria-hidden="true"
            >
              {{ value.unavailable === 'sold-out' ? $t('product.soldOut') : $t('product.unavailable') }}
            </span>

            <ProductPrice
              v-else-if="value.variant?.price"
              :price="value.variant.price"
              class="font-normal text-muted"
            />
          </template>
        </ProductOptionValue>
      </div>
    </fieldset>
  </div>
</template>
