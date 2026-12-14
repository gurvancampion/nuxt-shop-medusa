<script setup lang="ts">
import type { FormErrorEvent, FormInputEvents, FormSubmitEvent } from '@nuxt/ui'

import { cartFailure } from '#shared/cart'

/**
 * Checkout's first step: the shopper's email, the shipping address, and the billing address, which is the shipping
 * address unless the shopper unticks the box. Both addresses use the account's address form, with the countries of
 * the cart's region. A signed-in customer's email and saved addresses come in through the slots and `state`, see
 * `CheckoutInformationState`, without changing the step
 */
const emit = defineEmits<{
  /** The cart has the email and the addresses */
  done: []
}>()

defineSlots<{
  /** Under the email field, like who is signed in, which fills `state.email` */
  'contact'?: (props: { state: CheckoutInformationState }) => unknown
  /** Above the shipping address form, like a signed-in customer's saved addresses, which fill `state.shipping` */
  'shipping-address'?: (props: { state: CheckoutInformationState }) => unknown
  /** Above the billing address form, once it differs from the shipping address, filling `state.billing` */
  'billing-address'?: (props: { state: CheckoutInformationState }) => unknown
}>()

const cart = useCart()
const checkout = useCheckout()
const { t } = useI18n()

const sameAddress = (a: AddressInput, b: AddressInput) =>
  JSON.stringify(pickAddress(a)) === JSON.stringify(pickAddress(b))

// The form starts from the cart, like when the shopper comes back to the step. A region with one country already has
// it on the cart's shipping address, a new address otherwise starts in the market's country, see `AccountAddressForm`
// A billing address without a shipping address starts over too, like after the cart moved to another market, where
// Medusa removed the shipping address of a country the new market doesn't ship to
const initial = (): CheckoutInformationState => {
  const current = cart.cart.value
  const shipped = isCompleteAddress(current?.shipping_address)
  const shipping = pickAddress(current?.shipping_address)
  const billing = pickAddress(shipped ? current?.billing_address : undefined)

  return {
    email: current?.email ?? '',
    shipping,
    billing,
    sameBilling: !shipped || !isCompleteAddress(current?.billing_address) || sameAddress(shipping, billing)
  }
}

const state = reactive(initial())

// The cart can change hands while the step is open, like when the shopper signs in in another tab: Medusa then sets
// its email to the customer's, which the field follows. The addresses stay as they are, on the cart and in the form
watch(() => cart.cart.value?.customer?.id, (owner) => {
  const email = cart.cart.value?.email

  if (owner && email) state.email = email
})

const countries = useAddressCountries(() => cart.cart.value?.region_id)

/** The fields a checkout address needs on top of the street, the city and the country: a parcel needs a name */
const REQUIRED = ['first_name', 'last_name', 'postal_code'] as const

const errors = customerFieldErrors(t)

const validate = (value: Partial<CheckoutInformationState>) => errors.email('email', value.email)

// Before the page has hydrated the fields stay disabled: a form sent then would go to the page's URL as a query string,
// with the email and the address in it
const hydrated = ref(false)

onMounted(() => {
  hydrated.value = true
})

const saving = ref(false)
const error = ref<string>()
const alert = useTemplateRef<{ $el: HTMLElement }>('alert')

const onSubmit = async (event: FormSubmitEvent<CheckoutInformationState>) => {
  if (saving.value) return

  saving.value = true
  error.value = undefined

  try {
    const { email, shipping, billing } = event.data

    await checkout.saveInformation({
      email: email.trim(),
      shipping: shipping as AddressOutput,
      billing: state.sameBilling ? undefined : billing as AddressOutput
    })

    emit('done')
  } catch (cause) {
    error.value = cartFailure(cause) === 'missing' ? t('checkout.errors.missing') : t('checkout.information.error')

    await nextTick()
    alert.value?.$el.focus()
  } finally {
    saving.value = false
  }
}

// A field's error updates as the shopper types, once they've left it once, and on submit: not when it loses the focus,
// which can be to the button, see `validateOn` in `AccountAddressForm`
const VALIDATE_ON: FormInputEvents[] = ['input']

// The focus goes to the first field in error on the page, which reads its message. The form's own loading state is off,
// `saving` disables the fields instead: the form would disable them while it validates, and still be disabled when it
// tells about the errors, and a disabled field can't take the focus
const onError = async (event: FormErrorEvent) => {
  await nextTick()

  const fields = event.errors.flatMap(error => error.id ? document.getElementById(error.id) ?? [] : [])
  const first = fields.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)[0]

  first?.focus()
}
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    :validate-on="VALIDATE_ON"
    :disabled="!hydrated || saving"
    :loading-auto="false"
    class="flex flex-col gap-8"
    @submit="onSubmit"
    @error="onError"
  >
    <div>
      <UFormField
        :label="$t('checkout.information.email')"
        name="email"
        required
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="email"
          inputmode="email"
          spellcheck="false"
          :maxlength="254"
          class="w-full"
        />
      </UFormField>

      <slot
        name="contact"
        :state="state"
      />
    </div>

    <fieldset>
      <legend class="mb-4 text-base font-medium text-highlighted">
        {{ $t('checkout.information.shippingAddress') }}
      </legend>

      <slot
        name="shipping-address"
        :state="state"
      />

      <AccountAddressForm
        v-model="state.shipping"
        nested
        name="shipping"
        section="shipping"
        :countries="countries"
        :required="[...REQUIRED]"
        :disabled="!hydrated || saving"
        :validate-on="VALIDATE_ON"
      />
    </fieldset>

    <fieldset>
      <legend class="mb-4 text-base font-medium text-highlighted">
        {{ $t('checkout.information.billingAddress') }}
      </legend>

      <UCheckbox
        v-model="state.sameBilling"
        :label="$t('checkout.information.sameBilling')"
      />

      <div
        v-if="!state.sameBilling"
        class="mt-6"
      >
        <slot
          name="billing-address"
          :state="state"
        />

        <AccountAddressForm
          v-model="state.billing"
          nested
          name="billing"
          section="billing"
          :countries="countries"
          :required="[...REQUIRED]"
          :disabled="!hydrated || saving"
          :validate-on="VALIDATE_ON"
        />
      </div>
    </fieldset>

    <UAlert
      v-if="error"
      ref="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="error"
      role="alert"
      tabindex="-1"
    />

    <div>
      <UButton
        type="submit"
        size="xl"
        :loading="saving"
        :label="$t('checkout.information.continue')"
        trailing-icon="i-lucide-arrow-right"
      />
    </div>
  </UForm>
</template>
