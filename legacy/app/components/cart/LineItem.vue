<script setup lang="ts">
import type { CartLine } from '~/utils/cart'

import { attachQuantityInput } from '@shopify/hydrogen'

const props = withDefaults(defineProps<{
  line: CartLine
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const { formProps, register } = useCartForm()
const pendingLines = useCart(state => state.pending.lines)
const lineErrors = useCart(state => state.errors.lines)
const localePath = useLocalePath()

const merchandise = computed(() => props.line.merchandise)
const to = computed(() => merchandise.value?.product.handle ? localePath(`/products/${merchandise.value.product.handle}`) : undefined)
const defaultVariant = computed(() => merchandise.value?.title === 'Default Title')

const optimistic = computed(() => props.line.id.startsWith('optimistic:'))
const pending = computed(() => pendingLines.value.has(props.line.id))
const errors = computed(() => lineErrors.value.get(props.line.id)?.userErrors ?? [])

const lg = computed(() => props.size === 'lg')

const errorId = useId()

const formRef = useTemplateRef('form')
const quantityRef = useTemplateRef('quantity')

let detachQuantityInput: (() => void) | undefined

onMounted(() => {
  if (formRef.value && quantityRef.value) detachQuantityInput = attachQuantityInput(quantityRef.value, formRef.value)
})

onBeforeUnmount(() => detachQuantityInput?.())
</script>

<template>
  <li class="border-b border-default">
    <form
      ref="form"
      v-bind="formProps()"
      class="relative grid grid-cols-[96px_minmax(0,1fr)]"
      :class="lg ? 'gap-6 py-6 md:grid-cols-[128px_minmax(0,1fr)]' : 'gap-4 py-5'"
    >
      <button
        v-bind="register('set')"
        class="sr-only"
        tabindex="-1"
      />

      <input
        type="hidden"
        v-bind="register('lineId', { value: line.id })"
      >

      <NuxtLink
        :to="to"
        :aria-label="`${$t('product.view')}: ${merchandise?.product.title}`"
        class="group block aspect-square overflow-hidden rounded-lg bg-elevated"
      >
        <NuxtImg
          v-if="merchandise?.image?.url"
          provider="shopify"
          :src="merchandise.image.url"
          :alt="merchandise.image.altText ?? merchandise.product.title"
          width="256"
          height="256"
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
              {{ merchandise?.product.title }}
            </NuxtLink>

            <p
              v-if="merchandise?.title && !defaultVariant"
              class="text-muted"
              :class="lg ? 'mt-1 text-sm' : 'mt-0.75 text-[13px]'"
            >
              {{ merchandise.title }}
            </p>

            <ProductPrice
              v-if="lg && line.cost.amountPerQuantity"
              :price="line.cost.amountPerQuantity"
              :compare-at-price="line.cost.compareAtAmountPerQuantity"
              class="mt-0.5 text-sm text-muted tabular-nums"
            />
          </div>

          <!-- `subtotalAmount` is the line before its own discounts, so it's struck through when one applies -->
          <ProductPrice
            :price="line.cost.totalAmount"
            :compare-at-price="line.cost.subtotalAmount"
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
            class="inline-flex h-10 items-center p-0.5 rounded-full bg-elevated transition-opacity has-[input:focus-visible]:outline-3"
            :class="{ 'opacity-50': pending }"
          >
            <UButton
              type="submit"
              v-bind="register('decrease')"
              icon="i-lucide-minus"
              color="neutral"
              variant="ghost"
              square
              class="size-9 justify-center rounded-full hover:bg-default active:bg-default"
              :ui="{ leadingIcon: 'size-3.5' }"
              :aria-label="$t('cart.decrease')"
              :disabled="optimistic"
            />

            <input
              ref="quantity"
              data-vaul-no-drag
              v-bind="register('quantity', { value: line.quantity, interactive: true })"
              readonly
              class="text-center font-medium tabular-nums bg-transparent pointer-events-none focus:outline-none"
              :class="lg ? 'w-8 text-[15px]' : 'w-7 text-sm'"
              :aria-label="$t('product.quantity')"
              :aria-invalid="errors.length > 0 || undefined"
              :aria-describedby="errors.length ? errorId : undefined"
              :disabled="optimistic"
            >

            <UButton
              type="submit"
              v-bind="register('increase')"
              icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              square
              class="size-9 justify-center rounded-full hover:bg-default active:bg-default"
              :ui="{ leadingIcon: 'size-3.5' }"
              :aria-label="$t('cart.increase')"
              :disabled="optimistic"
            />
          </div>

          <!-- Still a submit button of the line's form, so removing works without JavaScript -->
          <UButton
            type="submit"
            v-bind="register('remove')"
            color="neutral"
            variant="soft"
            icon="i-lucide-trash-2"
            square
            :aria-label="$t('cart.remove')"
            class="text-muted hover:text-highlighted rounded-full"
            :disabled="optimistic"
          />
        </div>

        <div
          v-if="errors.length"
          :id="errorId"
          role="alert"
          class="text-sm text-error"
        >
          <p
            v-for="error in errors"
            :key="error.message"
          >
            {{ error.message }}
          </p>
        </div>
      </div>
    </form>
  </li>
</template>
