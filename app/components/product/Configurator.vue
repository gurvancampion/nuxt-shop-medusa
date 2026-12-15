<script setup lang="ts">
import * as z from 'zod'

const props = withDefaults(defineProps<{
  product: Pick<ProductDetail, 'title' | 'handle' | 'thumbnail' | 'images'>
  /**
   * The URL each option value leads to, on the product page, see `ProductOptionGroup`. The choose options modal has none
   */
  to?: (selectedOptions: SelectedOption[]) => string
  /** The title is the page heading on the product page and a section heading in the options modal */
  heading?: 'h1' | 'h2'
  /** Drops the stats row and tightens the layout so the options modal fits the screen */
  compact?: boolean
}>(), {
  heading: 'h1'
})

const emit = defineEmits<{
  /**
   * The chosen variant is on its way to the cart, which shows it in the drawer at once. For the options modal, which
   * closes then and opens the drawer itself: a compact configurator leaves the drawer to it. `quiet` keeps the drawer
   * closed, for an agent whose panel already shows what it does
   */
  add: [variantId: string, quantity: number, quiet: boolean]
}>()

const form = useProductForm()
const id = useId()

const quantity = ref(1)

const variant = computed(() => form.selectedVariant.value)

// The one rule of the cards, the product page and quick add, see `isVariantPurchasable`
const addable = computed(() => !!variant.value?.purchasable)
const soldOut = computed(() => !!variant.value?.price && !variant.value.inStock)

const choosable = computed(() => form.choosable.value)
const selection = computed(() => form.selectedOptions.value.map(option => option.value))

const price = computed(() => variant.value?.price)

const stats = computed(() => [
  { label: $t('product.price'), value: undefined as number | undefined },
  ...choosable.value.slice(0, 2).map(option => ({ label: option.name, value: option.values.length }))
])

const multiply = (money: ProductPrice | undefined, count: number) => money
  ? { ...money, amount: money.amount * count, originalAmount: money.originalAmount * count }
  : undefined

const total = computed(() => multiply(price.value, quantity.value))

const summary = computed(() => `${quantity.value} × ${[props.product.title, ...selection.value].join(', ')}`)

const maxQuantity = computed(() => {
  const left = variant.value?.quantity

  return left && left > 0 ? Math.min(left, 10) : 10
})

watch(maxQuantity, (max) => {
  if (quantity.value > max) quantity.value = max
})

const label = computed(() => {
  if (addable.value) return $t('product.add')
  if (!variant.value) return $t('product.unavailable')

  return soldOut.value ? $t('product.soldOut') : $t('product.unavailable')
})

const availability = computed(() => {
  if (!variant.value?.price) return { color: 'bg-(--ui-text-dimmed)', label: $t('product.unavailable') }
  if (soldOut.value) return { color: 'bg-(--ui-text-dimmed)', label: $t('product.soldOut') }
  if (variant.value.lowStock) return { color: 'bg-warning', label: $t('product.lowStock', { count: variant.value.quantity ?? 0 }) }

  return { color: 'bg-success', label: $t('product.inStock') }
})

const stepper = { color: 'neutral', variant: 'soft', class: 'size-9 justify-center rounded-full' } as const

const quantityInput = useTemplateRef('quantityInput')

// Set on the `<input>` alone: the `readonly` prop would also disable the steppers and the arrow keys
onMounted(() => {
  if (quantityInput.value?.inputRef) quantityInput.value.inputRef.readOnly = true
})

const assistant = useAssistant()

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

const cart = useCart()
const drawer = useCartDrawer()

// The failure of the last add, like asking for more than the stock: the drawer shows it on the line, and an agent reads it
const adding = ref(false)

/**
 * Adds the chosen variant with the quantity, opening the drawer at once with its line, or leaving that to the options
 * modal when compact. Resolves once the cart has answered. `quiet` leaves the drawer closed, for an agent whose panel
 * already shows what it does
 */
const add = async ({ quiet = false } = {}): Promise<CartResult | undefined> => {
  const chosen = variant.value

  if (!chosen || !addable.value) return

  const image = props.product.images.find(image => image.id === chosen.images[0])?.url ?? props.product.thumbnail

  if (!quiet && !props.compact) drawer.value = true

  emit('add', chosen.id, quantity.value, quiet)

  adding.value = true

  try {
    return await cart.add(chosen.id, quantity.value, {
      handle: props.product.handle,
      title: props.product.title,
      variantTitle: chosen.title,
      thumbnail: image,
      unitPrice: chosen.price
    })
  } finally {
    adding.value = false
  }
}

const submit = () => add()

// The wallet buttons, in the product page's buy panel only, not in the options modal: a press buys the chosen variant
// and quantity on a cart of its own, see `ExpressCheckout`. Rendered once the page has hydrated, so the server's HTML
// stays the same for every visitor, only with a Stripe key, and only once the visitor accepted cookies: Stripe's script
// sets its own fraud-prevention cookies as it loads, which a product page that's only being looked at doesn't need,
// unlike checkout's payment step
const consent = useConsent()
const mounted = ref(false)

onMounted(() => {
  mounted.value = true
})

const walletShown = computed(() => mounted.value && !props.compact && consent.choice.value === 'accepted' && !!useStripeSettings().publishableKey)

const walletChoice = computed(() => {
  const chosen = variant.value

  if (!chosen?.price || !addable.value) return null

  return {
    variantId: chosen.id,
    quantity: quantity.value,
    title: [props.product.title, ...selection.value].join(', '),
    total: chosen.price.amount * quantity.value,
    currency: chosen.price.currencyCode
  }
})

const { locale } = useI18n()
const route = useRoute()

// The choose options modal of a recommended product opens over the product page, whose own configurator then leaves the
// tools to it: an agent's call goes to the first configurator that offers them
const modals = useState('configurator-modals', () => 0)

if (props.compact) {
  onMounted(() => modals.value++)
  onBeforeUnmount(() => modals.value--)
}

const covered = computed(() => !props.compact && modals.value > 0)

// On the product page the choice goes into the URL, which a navigation then updates: the tool answers once it has
const settled = () => !props.to || props.to(form.selectedOptions.value) === route.fullPath

// What an agent reads after choosing options: every choice, what's chosen, what it costs and whether it can be bought
const describe = () => ({
  product: props.product.title,
  options: Object.fromEntries(choosable.value.map(option => [option.name, option.values.map(value => value.name)])),
  selected: Object.fromEntries(choosable.value.map(option => [option.name, option.values.find(value => value.selected)?.name ?? null])),
  price: price.value ? formatMoney(price.value.amount, price.value.currencyCode, locale.value) : null,
  ...isDiscounted(price.value) && { compareAtPrice: formatMoney(price.value!.originalAmount, price.value!.currencyCode, locale.value) },
  available: addable.value,
  ...!addable.value && { reason: availability.value.label }
})

useAgentTool(defineAgentTool({
  name: 'select_options',
  description: 'Choose options of the product on screen, like its size or color, and get the price and availability of that choice. Use when the user picks a variant, before adding the product to the cart.',
  input: z.object({
    options: z.record(z.string(), z.string()).describe('Option names and the values to choose, like {"Size": "M"}, in the language on screen.')
  })
}), {
  enabled: () => !covered.value,
  async execute({ options }) {
    const result = form.selectByName(options)

    if (result.status === 'invalid') throw new Error(`${result.reason} ${JSON.stringify(describe().options)}`)

    await until(settled)

    return describe()
  }
})

// Adds like the button does, so the drawer opens on the new line, unless the assistant's panel already shows what the
// agent did. On the product page it opens once the cart has answered: the drawer is a modal, which would cover the
// activity's stop button while the call runs. A call the visitor stopped before the cart was asked adds nothing, and
// once stopped the drawer stays closed. The request already sent can't be taken back, so the item may be in the cart,
// which the header's count shows: the description tells the agent to read the cart
useAgentTool(defineAgentTool({
  name: 'add_to_cart',
  description: 'Add the product on screen to the cart, with the options selected on the page. Use when the user wants to buy it, after choosing its options with select_options. If the user stops it, the item may already be in the cart: read it with get_cart.',
  input: z.object({
    quantity: z.number().int().min(1).max(10).optional().describe('How many to add, 1 by default.')
  })
}), {
  enabled: () => addable.value && !covered.value,
  async execute({ quantity: count = 1 }, { signal }) {
    if (count > maxQuantity.value) throw new Error(`The quantity must be a whole number from 1 to ${maxQuantity.value}.`)

    quantity.value = count

    await nextTick()

    const added = summary.value

    if (signal.aborted) throw new Error('Stopped before anything was added.')

    const result = await add({ quiet: assistant.open.value || !props.compact })

    if (result && !signal.aborted && !assistant.open.value && !props.compact) drawer.value = true

    if (!result) throw new Error(`${describe().reason ?? 'This choice'} can't be added to the cart.`)
    if (!result.ok) throw new Error(result.message)

    return `Added ${added} to the cart. The cart now holds ${cart.count.value} items.`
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
              v-else-if="price"
              :price="price"
              discount
              class="justify-center"
            />

            <template v-else>
              &mdash;
            </template>
          </dd>
        </div>
      </dl>

      <ProductOptionGroup
        :to="props.to"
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

      <!-- What the product page adds under the options, like other products of its collection -->
      <slot />
    </div>

    <div
      ref="buyBar"
      class="sticky bottom-0 z-10 border-t border-default bg-default/94 px-10 pt-4 pb-6 backdrop-blur-sm"
    >
      <form @submit.prevent="submit">
        <div class="mb-3 flex items-baseline justify-between gap-4">
          <span class="min-w-0 truncate text-sm text-muted">{{ summary }}</span>

          <ProductPrice
            v-if="total"
            :price="total"
            class="shrink-0 text-xl font-medium text-highlighted"
          />
        </div>

        <LazyExpressCheckout
          v-if="walletShown"
          placement="product"
          :choice="walletChoice"
        />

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
            type="submit"
            name="add-to-cart"
            size="xl"
            block
            :loading="adding"
            :disabled="!addable"
            :label="label"
            class="min-w-0 flex-1 px-2"
          />
        </div>

        <p class="mt-2.5 text-center text-xs text-muted">
          {{ $t('cart.taxes') }}
        </p>
      </form>
    </div>
  </div>
</template>
