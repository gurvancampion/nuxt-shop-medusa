<script setup lang="ts">
const props = withDefaults(defineProps<{
  line: CartLineState
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const cart = useCart()
const localePath = useLocalePath()

const to = computed(() => props.line.handle ? localePath(`/products/${props.line.handle}`) : undefined)

// A line still being added has no id until Medusa answers: it can't be changed yet
const optimistic = computed(() => !props.line.id)
const pending = computed(() => props.line.pending)
const error = computed(() => cart.lineError(props.line.variantId))

const lg = computed(() => props.size === 'lg')

const errorId = useId()

const change = (quantity: number) => {
  if (props.line.id) cart.setQuantity(props.line.id, quantity)
}
</script>

<template>
  <li
    class="border-b border-default"
    :aria-busy="pending || undefined"
  >
    <div
      class="relative grid grid-cols-[96px_minmax(0,1fr)]"
      :class="lg ? 'gap-6 py-6 md:grid-cols-[128px_minmax(0,1fr)]' : 'gap-4 py-5'"
    >
      <NuxtLink
        :to="to"
        :aria-label="`${$t('product.view')}: ${line.title}`"
        class="group block aspect-square overflow-hidden rounded-lg bg-elevated"
      >
        <ProductImage
          v-if="line.thumbnail"
          :src="line.thumbnail"
          :alt="line.title"
          sizes="96px md:128px"
          class="size-full object-cover transition-transform duration-600 ease-soft group-hover:scale-105"
        />
      </NuxtLink>

      <div
        class="flex flex-col justify-between gap-3"
        :class="lg ? 'min-h-24 md:min-h-32' : 'min-h-24'"
      >
        <div
          class="flex justify-between"
          :class="lg ? 'gap-4' : 'gap-3'"
        >
          <div class="min-w-0">
            <NuxtLink
              :to="to"
              class="block font-medium text-highlighted"
              :class="lg ? 'text-[17px]' : 'text-[15px]'"
            >
              {{ line.title }}
            </NuxtLink>

            <p
              v-if="line.variantTitle"
              class="text-muted"
              :class="lg ? 'mt-1 text-sm' : 'mt-0.75 text-[13px]'"
            >
              {{ line.variantTitle }}
            </p>

            <!-- The price of one, its price before a sale struck through -->
            <ProductPrice
              v-if="lg && line.unitPrice"
              :price="line.unitPrice"
              class="mt-0.5 text-sm text-muted tabular-nums"
            />
          </div>

          <!-- The line's amount, struck through before the promotions that lowered it. It is Medusa's last answer, faded
            while a change is on its way -->
          <ProductPrice
            v-if="line.amount"
            :price="line.amount"
            class="h-fit font-medium tabular-nums whitespace-nowrap transition-opacity"
            :class="[lg ? 'text-[17px]' : 'text-[15px]', { 'opacity-50': pending }]"
          />
        </div>

        <div
          class="flex items-center justify-between"
          :class="lg ? 'gap-4' : 'gap-3'"
        >
          <div
            role="group"
            :aria-label="$t('product.quantity')"
            class="inline-flex h-10 items-center p-0.5 rounded-full bg-elevated transition-opacity has-[[role=spinbutton]:focus-visible]:outline-3"
            :class="{ 'opacity-50': pending }"
          >
            <UButton
              icon="i-lucide-minus"
              color="neutral"
              variant="ghost"
              square
              class="size-9 justify-center rounded-full hover:bg-default active:bg-default"
              :ui="{ leadingIcon: 'size-3.5' }"
              :aria-label="$t('cart.decrease')"
              :disabled="optimistic"
              @click="change(line.quantity - 1)"
            />

            <!-- A stepper, like the product page's: the buttons and the arrow keys change it, it can't be typed in. Each
              change is read out once it has settled, see `Lines.vue` -->
            <span
              role="spinbutton"
              data-vaul-no-drag
              :tabindex="optimistic ? -1 : 0"
              class="text-center font-medium tabular-nums focus:outline-none"
              :class="lg ? 'w-8 text-[15px]' : 'w-7 text-sm'"
              :aria-label="$t('product.quantity')"
              :aria-valuenow="line.quantity"
              aria-valuemin="1"
              :aria-invalid="!!error || undefined"
              :aria-describedby="error ? errorId : undefined"
              :aria-disabled="optimistic || undefined"
              @keydown.up.prevent="change(line.quantity + 1)"
              @keydown.down.prevent="line.quantity > 1 && change(line.quantity - 1)"
            >{{ line.quantity }}</span>

            <UButton
              icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              square
              class="size-9 justify-center rounded-full hover:bg-default active:bg-default"
              :ui="{ leadingIcon: 'size-3.5' }"
              :aria-label="$t('cart.increase')"
              :disabled="optimistic"
              @click="change(line.quantity + 1)"
            />
          </div>

          <UButton
            color="neutral"
            variant="soft"
            icon="i-lucide-trash-2"
            square
            :aria-label="$t('cart.remove')"
            class="text-muted hover:text-highlighted rounded-full"
            :disabled="optimistic"
            @click="change(0)"
          />
        </div>

        <!-- Read out with the line's other changes, see `Lines.vue` -->
        <p
          v-if="error"
          :id="errorId"
          class="text-sm text-error"
        >
          {{ error }}
        </p>
      </div>
    </div>
  </li>
</template>
