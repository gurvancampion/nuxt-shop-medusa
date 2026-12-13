<script setup lang="ts">
import type { LocationQuery } from 'vue-router'

import type { ProductFormData } from '~/utils/product-form'

import { canAddToCart, formatMoney } from '@shopify/hydrogen'

const props = withDefaults(defineProps<{
  product: ProductFormFieldsFragment
  query?: LocationQuery
  loading?: boolean
  /** The title is the page heading on the product page and a section heading in the options modal */
  heading?: 'h1' | 'h2'
  /** Drops the stats row and tightens the layout so the options modal fits the screen */
  compact?: boolean
}>(), {
  heading: 'h1'
})

const emit = defineEmits<{
  submit: []
}>()

const open = useCartDrawer()
const form = useProductForm()
const id = useId()

const quantity = ref(1)

const addable = computed(() => canAddToCart(props.product as ProductFormData, form.options))
const soldOut = computed(() => form.selectedVariant?.availableForSale === false)
const lowStock = computed(() => isLowStock(form.selectedVariant ?? undefined))

const choosable = computed(() => form.options.filter(option => option.values.length > 1))
const selection = computed(() => choosable.value
  .map(option => option.values.find(value => value.selected)?.name)
  .filter((name): name is string => !!name))

const price = computed(() => form.selectedVariant?.price ?? props.product.priceRange.minVariantPrice)
const compareAtPrice = computed(() => form.selectedVariant?.compareAtPrice)

const stats = computed(() => [
  { label: $t('product.price'), value: undefined as number | undefined },
  ...choosable.value.slice(0, 2).map(option => ({ label: option.name, value: option.values.length }))
])

const multiply = <T extends PriceFieldsFragment>(money: T | null | undefined, count: number) =>
  money ? { ...money, amount: (Number(money.amount) * count).toFixed(2) } : undefined

const total = computed(() => multiply(price.value, quantity.value)!)
const compareAtTotal = computed(() => multiply(compareAtPrice.value, quantity.value))

const summary = computed(() => `${quantity.value} × ${[props.product.title, ...selection.value].join(', ')}`)

const errors = computed(() => [
  ...form.errors.userErrors,
  ...form.errors.warnings,
  ...form.errors.networkErrors
])

const maxQuantity = computed(() => {
  const quantity = form.selectedVariant?.quantityAvailable

  return quantity && quantity > 0 ? Math.min(quantity, 10) : 10
})

watch(maxQuantity, (max) => {
  if (quantity.value > max) quantity.value = max
})

const label = computed(() => {
  if (addable.value) return $t('product.add')
  if (!form.selectedVariant) return $t('product.selectOptions')

  return soldOut.value ? $t('product.soldOut') : $t('product.unavailable')
})

const availability = computed(() => {
  if (!form.selectedVariant) return { color: 'bg-(--ui-text-dimmed)', label: $t('product.unavailable') }
  if (soldOut.value) return { color: 'bg-(--ui-text-dimmed)', label: $t('product.soldOut') }
  if (lowStock.value) return { color: 'bg-warning', label: $t('product.lowStock', { count: form.selectedVariant.quantityAvailable ?? 0 }) }

  return { color: 'bg-success', label: $t('product.inStock') }
})

const stepper = { color: 'neutral', variant: 'soft', class: 'size-9 justify-center rounded-full' } as const

const quantityInput = useTemplateRef('quantityInput')

// Set on the `<input>` alone: the `readonly` prop would also disable the steppers and the arrow keys
onMounted(() => {
  if (quantityInput.value?.inputRef) quantityInput.value.inputRef.readOnly = true
})

const assistant = useAssistant()

// Whether the add comes from an agent while the assistant's panel is open, which already shows what it did
let quiet = false

// The assistant's floating button sits above the buy bar pinned to the bottom of the product page
const buyBar = useTemplateRef('buyBar')

if (!props.compact) {
  let observer: ResizeObserver | undefined

  onMounted(() => {
    observer = new ResizeObserver(([entry]) => assistant.offset.value = entry?.borderBoxSize[0]?.blockSize ?? 0)

    if (buyBar.value) observer.observe(buyBar.value)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    assistant.offset.value = 0
  })
}

const openCart = () => {
  if (!quiet) open.value = true

  emit('submit')
}

const { locale } = useI18n()
const formRef = useTemplateRef('addForm')

// The quick add modal of a recommended product opens over the product page, whose own configurator then leaves the
// tools to it: an agent's call goes to the first configurator that offers them
const modals = useState('configurator-modals', () => 0)

if (props.compact) {
  onMounted(() => modals.value++)
  onBeforeUnmount(() => modals.value--)
}

const covered = computed(() => !props.compact && modals.value > 0)

// The selected options are in the URL of the product page, which loads the variant they lead to. A selection without a
// variant has nothing to load
const missing = () => form.options.some(option => option.values.some(value => value.selected && !value.exists))

const settled = () => !props.loading && (missing() || !!form.selectedVariant?.selectedOptions.every(({ name, value }) =>
  form.options.find(option => option.name === name)?.values.find(candidate => candidate.selected)?.name === value))

// What an agent reads after choosing options or adding the product: every choice, what's chosen and what it costs
const describe = () => ({
  product: props.product.title,
  options: Object.fromEntries(choosable.value.map(option => [option.name, option.values.map(value => value.name)])),
  selected: Object.fromEntries(choosable.value.map(option => [option.name, option.values.find(value => value.selected)?.name ?? null])),
  price: formatMoney(price.value, { locale: locale.value }).toString(),
  ...isDiscounted(price.value, compareAtPrice.value) && { compareAtPrice: formatMoney(compareAtPrice.value, { locale: locale.value }).toString() },
  available: addable.value
})

useAgentTool(defineAgentTool<{ options: Record<string, string> }>({
  name: 'select_options',
  description: 'Choose options of the product on screen, like its size or color, and get the price and availability of that choice. Use when the user picks a variant, before adding the product to the cart.',
  inputSchema: {
    type: 'object',
    properties: {
      options: {
        type: 'object',
        additionalProperties: { type: 'string' },
        description: 'Option names and the values to choose, like {"Size": "M"}.'
      }
    },
    required: ['options']
  },
  async execute({ options }) {
    const choices = Object.entries(options).map(([name, value]) => {
      const option = form.options.find(option => option.name.toLowerCase() === name.toLowerCase())
      const match = option?.values.find(candidate => candidate.name.toLowerCase() === value.toLowerCase())

      if (!option || !match) throw new Error(`"${name}: ${value}" isn't an option of this product. ${JSON.stringify(describe().options)}`)

      return [option.name, match.name] as const
    })

    // One option at a time, like the visitor does. A choice the others don't allow yet gets a second try once they're set
    const rejected = choices.filter(choice => form.selectOption(...choice).status === 'invalid')

    for (const choice of rejected) {
      const result = form.selectOption(...choice)

      if (result.status === 'invalid') throw new Error(result.reason)
    }

    await until(settled)

    return describe()
  }
}), {
  enabled: () => !covered.value
})

// Submits the form like the button does, so the cart drawer opens and shows the new line to the visitor, unless the
// assistant's panel already does
useAgentTool(defineAgentTool<{ quantity?: number }>({
  name: 'add_to_cart',
  description: 'Add the product on screen to the cart, with the options selected on the page. Use when the user wants to buy it, after choosing its options.',
  inputSchema: {
    type: 'object',
    properties: {
      quantity: { type: 'integer', minimum: 1, maximum: 10, description: 'How many to add, 1 by default.' }
    }
  }
}), {
  enabled: () => addable.value && !covered.value,
  async execute({ quantity: count = 1 }) {
    if (!Number.isInteger(count) || count < 1 || count > maxQuantity.value) throw new Error(`The quantity must be a whole number from 1 to ${maxQuantity.value}.`)

    quantity.value = count

    await nextTick()

    const added = summary.value

    // The cart drawer would cover the assistant's panel
    quiet = assistant.open.value
    formRef.value?.requestSubmit(formRef.value.querySelector<HTMLButtonElement>('[name="add-to-cart"]'))
    quiet = false

    await until(() => form.pending.value, 1000)

    if (!await until(() => !form.pending.value, 10000)) return `Still adding ${added} to the cart, read the cart to check.`

    if (errors.value.length) throw new Error(errors.value.map(error => error.message).join(' '))

    return `Added ${added} to the cart.`
  }
})
</script>

<template>
  <div class="flex flex-col">
    <div
      class="flex-1 px-10"
      :class="props.compact ? 'pt-8 pb-6' : 'pt-8 pb-8'"
    >
      <div class="text-center">
        <component
          :is="props.heading"
          class="font-medium text-highlighted"
          :class="props.compact ? 'text-3xl' : 'text-4xl sm:text-[40px]/[1.1]'"
        >
          {{ props.product.title }}
        </component>

        <p
          v-if="selection.length"
          class="mt-2 text-[15px] text-muted"
        >
          {{ selection.join(' · ') }}
        </p>

        <UBadge
          v-if="props.product.isGiftCard"
          color="neutral"
          variant="soft"
          :label="$t('product.giftCard')"
          class="mt-3"
        />
      </div>

      <dl
        v-if="!props.compact"
        class="mt-5 mb-6 grid text-center"
        :class="['grid-cols-1', 'grid-cols-2', 'grid-cols-3'][stats.length - 1]"
      >
        <div
          v-for="stat in stats"
          :key="stat.label"
          class="flex min-w-0 flex-col-reverse px-2"
        >
          <dt class="mt-0.5 truncate text-xs text-muted">
            {{ stat.label }}
          </dt>

          <dd class="text-[26px]/[1.3] font-medium tracking-[-0.01em] text-highlighted">
            <template v-if="stat.value !== undefined">
              {{ stat.value }}
            </template>

            <ProductPrice
              v-else
              :price="price"
              :compare-at-price="compareAtPrice"
              discount
              class="justify-center"
            />
          </dd>
        </div>
      </dl>

      <ProductOptionGroup
        :product="props.product"
        :query="props.query"
        :compact="props.compact"
        :class="{ 'mt-8': props.compact }"
      />

      <p
        class="flex items-center justify-center gap-2 text-[13px] text-muted"
        :class="choosable.length ? 'mt-4' : ''"
        aria-live="polite"
      >
        <span
          class="size-1.5 rounded-full"
          :class="availability.color"
        />
        {{ availability.label }}
      </p>

      <!-- What the product page adds under the options, like the products the store pairs with this one -->
      <slot />
    </div>

    <div
      ref="buyBar"
      class="sticky bottom-0 z-10 border-t border-default bg-default/94 px-10 pt-4 pb-6 backdrop-blur-sm"
    >
      <form
        ref="addForm"
        v-bind="form.formProps({ beforeSubmit: openCart })"
      >
        <input
          type="hidden"
          v-bind="form.register('merchandiseId', {})"
        >

        <input
          type="hidden"
          v-bind="form.register('quantity', { value: quantity })"
        >

        <div class="mb-3 flex items-baseline justify-between gap-4">
          <span class="min-w-0 truncate text-sm text-muted">{{ summary }}</span>

          <ProductPrice
            :price="total"
            :compare-at-price="compareAtTotal"
            class="shrink-0 text-xl font-medium text-highlighted"
          />
        </div>

        <div class="flex items-center gap-2">
          <label
            :for="id"
            class="sr-only"
          >
            {{ $t('product.quantity') }}
          </label>

          <UInputNumber
            :id="id"
            ref="quantityInput"
            v-model="quantity"
            :min="1"
            :max="maxQuantity"
            :focus-on-change="false"
            variant="none"
            increment-icon="i-lucide-plus"
            decrement-icon="i-lucide-minus"
            :increment="stepper"
            :decrement="stepper"
            :ui="{ root: 'w-26 shrink-0 rounded-md has-focus-visible:outline-3', base: 'px-10 text-[15px] pointer-events-none', increment: 'pe-0', decrement: 'ps-0' }"
          />

          <UButton
            v-bind="form.register('addToCart', {})"
            size="xl"
            block
            :loading="form.pending.value || (!form.selectedVariant && props.loading)"
            :disabled="!addable"
            :label="label"
            class="min-w-0 flex-1 px-2"
          />

          <ProductBuyWithShop
            v-if="!props.compact"
            :product="props.product"
            :quantity="quantity"
          />
        </div>

        <p
          v-for="error in errors"
          :key="error.message"
          role="alert"
          class="mt-2.5 text-center text-sm text-error"
        >
          {{ error.message }}
        </p>

        <p class="mt-2.5 text-center text-xs text-muted">
          {{ $t('cart.taxes') }}
        </p>
      </form>
    </div>
  </div>
</template>
