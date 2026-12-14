<script setup lang="ts">
import * as z from 'zod'

import { cartPromotions, cartSummary, PROMOTION_CODE_MAX_LENGTH } from '#shared/cart'

const props = withDefaults(defineProps<{
  /** `md` for the drawer and checkout, `lg` for the cart page */
  size?: 'md' | 'lg'
  /**
   * Offer the `apply_discount` agent tool. Checkout pages offer no tool at all, so an agent can never act there, see
   * `app/layouts/checkout.vue`
   */
  agentTool?: boolean
  /** No code can be applied or removed, like while checkout places the order */
  disabled?: boolean
}>(), {
  size: 'md',
  agentTool: true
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
// Medusa leave out, or one checkout applies once there's a shipping method, as a note
const message = computed(() => cart.codeMessage.value)
const error = computed(() => message.value && ['invalid', 'inapplicable', 'unapplied', 'error'].includes(message.value.kind) ? message.value.message : undefined)
const note = computed(() => message.value && ['already', 'waiting', 'dropped'].includes(message.value.kind) ? message.value.message : undefined)

watch(discountCode, (value) => {
  if (value && (error.value || note.value)) cart.dismissCodeMessage()
})

const apply = async () => {
  const code = discountCode.value.trim()

  if (!code || applying.value || props.disabled) return

  applying.value = true

  try {
    const result = await cart.applyCode(code)

    if (result.kind === 'applied' || result.kind === 'already' || result.kind === 'waiting') discountCode.value = ''

    return result
  } finally {
    applying.value = false
  }
}

const list = useTemplateRef<HTMLUListElement>('list')
const form = useTemplateRef<HTMLFormElement>('form')

// The remove button goes away with its code. When it had the focus, the focus moves to the next code's remove button,
// or to the field when no code follows, instead of falling to the page. The field takes it only after a keyboard
// press, so a tap doesn't open a phone's keyboard. A removal that failed gives the focus back to the same button
const remove = async (code: string, event: Event) => {
  if (removing.value.includes(code) || props.disabled) return

  const button = event.currentTarget as HTMLElement
  const focused = document.activeElement === button
  const keyboard = button.matches(':focus-visible')
  const index = codes.value.indexOf(code)

  removing.value = [...removing.value, code]

  await cart.removeCode(code)

  removing.value = removing.value.filter(other => other !== code)

  await nextTick()

  // Lost: on the page, still on the button, or caught by a container around the field, like the drawer's focus trap
  const active = document.activeElement
  const lost = !active || active === document.body || active === button || (!!form.value && active.contains(form.value))

  if (!focused || !lost) return

  const next = list.value?.querySelectorAll<HTMLElement>('[data-remove-code]')[index]

  if (next) next.focus()
  else if (keyboard) form.value?.querySelector('input')?.focus()
}

// Fills in the field and applies the code like the button does, so the shopper sees the same code and message. Whether
// it's offered is fixed for the component's life, like its page
if (props.agentTool) useAgentTool(defineAgentTool({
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
      ref="list"
      class="flex flex-col gap-2"
      :class="lg ? 'mb-2.5' : 'mb-3'"
    >
      <li
        v-for="code in codes"
        :key="code"
        class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]"
      >
        <!-- As wide as the code, and never wider than the field: a longer code wraps instead of widening the drawer -->
        <UBadge
          color="success"
          variant="soft"
          icon="i-lucide-tag"
          class="h-auto min-h-7 max-w-full ps-2.5 pe-1 py-0.5 gap-1.5 text-[13px] font-semibold transition-opacity"
          :class="{ 'opacity-50': removing.includes(code) }"
          :ui="{ leadingIcon: 'size-3.5' }"
        >
          <span class="min-w-0 wrap-anywhere">{{ code }}</span>

          <template #trailing>
            <UButton
              color="success"
              variant="ghost"
              icon="i-lucide-x"
              square
              class="size-5.5 shrink-0 justify-center rounded-full"
              :ui="{ leadingIcon: 'size-3' }"
              :aria-label="$t('cart.discount.remove', { code })"
              :aria-describedby="`${id}-${code}`"
              :aria-disabled="removing.includes(code) || undefined"
              :disabled="disabled"
              data-remove-code
              @click="remove(code, $event)"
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
      ref="form"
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
        :disabled="disabled"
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
        :disabled="disabled"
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
