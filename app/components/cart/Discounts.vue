<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const discountCodes = useCart(state => state.data.discountCodes)
const pending = useCart(state => state.pending.discountCodes)
const errors = useCart(state => state.errors.discountCodes)
const errorsAt = useCart(state => state.errors.discountCodesUpdatedAt)

const { formProps, register } = useCartForm()

const discountCode = ref('')

/** The code being applied, to catch Shopify's answer for it */
const applying = ref<{ code: string, at: number }>()

/** A code Shopify doesn't know. It's taken off the cart and its message goes under the input */
const rejected = ref<{ code: string, message: string }>()

const removeForm = useTemplateRef('removeForm')
const removeButton = useTemplateRef('removeButton')

/** Why the last submission didn't reach Shopify, for an agent that submitted the form */
let skipped: string | undefined

const validate = (event: SubmitEvent) => {
  const code = discountCode.value.trim()

  skipped = !code
    ? 'Enter a discount code first.'
    : discountCodes.value.some(discount => discount.code.toLowerCase() === code.toLowerCase())
      ? `"${code}" is already on the cart.`
      : undefined

  if (skipped) {
    event.preventDefault()
    return
  }

  applying.value = { code: discountCode.value, at: Date.now() }
  rejected.value = undefined
}

const reset = () => discountCode.value = ''

watch(discountCode, (value) => {
  if (value) rejected.value = undefined
})

// Shopify keeps an unknown code on the cart and only says so in the response that added it
watch(errorsAt, async (at) => {
  if (!applying.value || at < applying.value.at) return

  const { code } = applying.value
  const notFound = errors.value.get(code)?.warnings.find(warning => warning.code === 'DISCOUNT_NOT_FOUND')

  applying.value = undefined

  if (!notFound || !discountCodes.value.some(discount => discount.code === code)) return

  rejected.value = { code, message: notFound.message }

  await nextTick()
  removeForm.value?.requestSubmit(removeButton.value)
})

const visibleCodes = computed(() => discountCodes.value.filter(discount => discount.code !== rejected.value?.code))

// An unknown code's warning lands on every code that doesn't apply, so it's left out here
const reasonOf = (code: string) => {
  const group = errors.value.get(code)

  return (group?.userErrors[0] ?? group?.warnings.find(warning => warning.code !== 'DISCOUNT_NOT_FOUND'))?.message
}

/**
 * Apply a discount code to the cart. Use when the user has a promo, gift or discount code to use on their order.
 * @tool
 */
async function applyDiscount() {
  if (skipped || !applying.value) return skipped

  const code = applying.value.code.trim()
  const same = (value: string) => value.toLowerCase() === code.toLowerCase()
  const sending = () => [...pending.value].some(same)

  // Shopify's answer, then the watcher above, which takes back a code Shopify doesn't know
  await until(sending, 1000)
  await until(() => !sending(), 10000)
  await nextTick()

  if (rejected.value && same(rejected.value.code)) return rejected.value.message

  const discount = discountCodes.value.find(discount => same(discount.code))

  if (!discount) return `"${code}" wasn't added to the cart.`

  return discount.applicable
    ? `Applied "${discount.code}".`
    : `"${discount.code}" is on the cart but doesn't apply yet: ${reasonOf(discount.code) ?? 'the cart doesn\'t meet its conditions'}.`
}

const lg = computed(() => props.size === 'lg')

const id = useId()
</script>

<template>
  <UFormField
    :label="$t('cart.discount.label')"
    :error="rejected?.message"
    class="w-full"
    :ui="{ label: lg ? 'text-default' : 'sr-only', container: lg ? undefined : 'mt-0' }"
  >
    <ul
      v-if="visibleCodes.length"
      class="flex flex-col gap-2"
      :class="lg ? 'mb-2.5' : 'mb-3'"
    >
      <li
        v-for="(discount, index) in visibleCodes"
        :key="discount.code"
        class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]"
      >
        <UBadge
          as="form"
          v-bind="formProps()"
          :color="discount.applicable ? 'success' : 'neutral'"
          variant="soft"
          icon="i-lucide-tag"
          :label="discount.code"
          class="h-7 ps-2.5 pe-1 py-0 gap-1.5 text-[13px] font-semibold transition-opacity"
          :class="{ 'opacity-50': pending.has(discount.code) }"
          :ui="{ leadingIcon: 'size-3.5' }"
        >
          <template #trailing>
            <input
              type="hidden"
              v-bind="register('discountCode', { value: discount.code })"
            >

            <UButton
              type="submit"
              v-bind="register('discount-remove')"
              :color="discount.applicable ? 'success' : 'neutral'"
              variant="ghost"
              icon="i-lucide-x"
              square
              class="size-5.5 justify-center rounded-full"
              :ui="{ leadingIcon: 'size-3' }"
              :aria-label="$t('cart.discount.remove', { code: discount.code })"
              :aria-describedby="discount.applicable || !pending.has(discount.code) ? `${id}-${index}` : undefined"
            />
          </template>
        </UBadge>

        <span
          v-if="discount.applicable"
          :id="`${id}-${index}`"
          class="sr-only"
        >
          {{ $t('cart.discount.applied') }}
        </span>

        <!-- A real code that doesn't apply to this cart yet, like one with a minimum. A code being applied reads as not applicable until Shopify answers -->
        <p
          v-else-if="!pending.has(discount.code)"
          :id="`${id}-${index}`"
          class="text-muted"
        >
          {{ reasonOf(discount.code) ?? $t('cart.discount.notApplicable') }}
        </p>
      </li>
    </ul>

    <!-- `applyDiscount` runs after the cart's own handler, which checks the code and sends it to Shopify -->
    <form
      v-bind="formProps({ beforeSubmit: validate, afterSubmit: reset })"
      class="flex gap-2"
      @submit="applyDiscount"
    >
      <UInput
        v-model="discountCode"
        data-vaul-no-drag
        v-bind="register('discountCode', { defaultValue: '' })"
        :placeholder="$t('cart.discount.placeholder')"
        autocomplete="off"
        variant="outline"
        size="md"
        class="grow min-w-0"
        :ui="{ base: ['px-3.5 sm:text-sm', lg ? 'h-11' : 'h-10'] }"
      />

      <UButton
        type="submit"
        v-bind="register('discount-apply')"
        color="neutral"
        variant="soft"
        :label="$t('cart.discount.apply')"
        class="justify-center"
        :class="lg ? 'h-11 px-5' : 'h-10 px-4.5'"
      />
    </form>

    <template #error="{ error }">
      <span role="alert">{{ error }}</span>
    </template>

    <!-- Takes the unknown code back off the cart -->
    <form
      v-if="rejected"
      ref="removeForm"
      v-bind="formProps()"
      hidden
    >
      <input
        type="hidden"
        v-bind="register('discountCode', { value: rejected.code })"
      >

      <button
        ref="removeButton"
        type="submit"
        v-bind="register('discount-remove')"
      />
    </form>
  </UFormField>
</template>
