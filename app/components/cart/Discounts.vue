<script setup lang="ts">
import * as z from 'zod'

import { cartPromotions, cartSummary, PROMOTION_CODE_MAX_LENGTH } from '#shared/cart'

const props = withDefaults(defineProps<{
  /** `md` for the drawer, `lg` for the cart page */
  size?: 'md' | 'lg'
}>(), {
  size: 'md'
})

const cart = useCart()
const { locale } = useI18n()

const discountCode = ref('')
const applying = ref(false)
/** Codes being removed, faded until Medusa answers */
const removing = ref<string[]>([])

// The codes the shopper entered. Automatic promotions only show in the summary: they can't be removed
const codes = computed(() => cartPromotions(cart.cart.value).filter(promotion => !promotion.automatic).map(promotion => promotion.code))

// The drawer and the cart page show the same message: a code Medusa refused, or one it accepted but that takes
// nothing off the cart and so isn't on it, under the field as an error. A code already there, or codes a change made
// Medusa leave out, as a note
const message = computed(() => cart.codeMessage.value)
const error = computed(() => message.value && ['invalid', 'inapplicable', 'error'].includes(message.value.kind) ? message.value.message : undefined)
const note = computed(() => message.value && ['already', 'dropped'].includes(message.value.kind) ? message.value.message : undefined)

watch(discountCode, (value) => {
  if (value && (error.value || note.value)) cart.dismissCodeMessage()
})

const apply = async () => {
  const code = discountCode.value.trim()

  if (!code || applying.value) return

  applying.value = true

  try {
    const result = await cart.applyCode(code)

    if (result.kind === 'applied' || result.kind === 'already') discountCode.value = ''

    return result
  } finally {
    applying.value = false
  }
}

const remove = async (code: string) => {
  removing.value = [...removing.value, code]

  await cart.removeCode(code)

  removing.value = removing.value.filter(other => other !== code)
}

// Fills in the field and applies the code like the button does, so the shopper sees the same code and message
useAgentTool(defineAgentTool({
  name: 'apply_discount',
  description: 'Apply a discount code to the cart and get what it takes off. Use when the user has a promo or discount code to use on their order.',
  input: z.object({
    code: z.string().trim().min(1).max(PROMOTION_CODE_MAX_LENGTH).describe('The code, as the user gave it.')
  })
}), {
  async execute({ code }) {
    discountCode.value = code

    await nextTick()

    const result = await apply()

    if (!result) throw new Error('Another code is being applied. Try again once it is done.')
    if (result.kind !== 'applied' && result.kind !== 'already') throw new Error(result.message)

    const row = cart.cart.value && cartSummary(cart.cart.value).rows.find(row => row.kind === 'discount' && row.code === result.code)

    return row
      ? `${result.message} It takes ${formatMoney(-row.amount, cart.cart.value!.currency_code, locale.value)} off. The cart total is now ${formatMoney(cart.cart.value!.total, cart.cart.value!.currency_code, locale.value)}.`
      : result.message
  }
})

const lg = computed(() => props.size === 'lg')

const id = useId()
</script>

<template>
  <UFormField
    :label="$t('cart.discount.label')"
    :error="error"
    :help="note"
    class="w-full"
    :ui="{ label: lg ? 'text-default' : 'sr-only', container: lg ? undefined : 'mt-0' }"
  >
    <ul
      v-if="codes.length"
      class="flex flex-col gap-2"
      :class="lg ? 'mb-2.5' : 'mb-3'"
    >
      <li
        v-for="code in codes"
        :key="code"
        class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]"
      >
        <UBadge
          color="success"
          variant="soft"
          icon="i-lucide-tag"
          :label="code"
          class="h-7 ps-2.5 pe-1 py-0 gap-1.5 text-[13px] font-semibold transition-opacity"
          :class="{ 'opacity-50': removing.includes(code) }"
          :ui="{ leadingIcon: 'size-3.5' }"
        >
          <template #trailing>
            <UButton
              color="success"
              variant="ghost"
              icon="i-lucide-x"
              square
              class="size-5.5 justify-center rounded-full"
              :ui="{ leadingIcon: 'size-3' }"
              :aria-label="$t('cart.discount.remove', { code })"
              :aria-describedby="`${id}-${code}`"
              :disabled="removing.includes(code)"
              @click="remove(code)"
            />
          </template>
        </UBadge>

        <span
          :id="`${id}-${code}`"
          class="sr-only"
        >
          {{ $t('cart.discount.applied') }}
        </span>
      </li>
    </ul>

    <form
      class="flex gap-2"
      @submit.prevent="apply"
    >
      <UInput
        v-model="discountCode"
        data-vaul-no-drag
        name="discountCode"
        :placeholder="$t('cart.discount.placeholder')"
        :maxlength="PROMOTION_CODE_MAX_LENGTH"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        variant="outline"
        size="md"
        class="grow min-w-0"
        :ui="{ base: ['px-3.5 sm:text-sm', lg ? 'h-11' : 'h-10'] }"
      />

      <UButton
        type="submit"
        color="neutral"
        variant="soft"
        :label="$t('cart.discount.apply')"
        :loading="applying"
        class="justify-center"
        :class="lg ? 'h-11 px-5' : 'h-10 px-4.5'"
      />
    </form>

    <!-- Read once a code is on the cart: the badge and the summary row show it -->
    <span
      class="sr-only"
      role="status"
    >
      {{ message?.kind === 'applied' ? message.message : '' }}
    </span>

    <!-- Nuxt UI shows the error slot whenever it's given, and then never the help -->
    <template
      v-if="error"
      #error="{ error: text }"
    >
      <span role="alert">{{ text }}</span>
    </template>

    <template
      v-else-if="note"
      #help="{ help }"
    >
      <span role="status">{{ help }}</span>
    </template>
  </UFormField>
</template>
