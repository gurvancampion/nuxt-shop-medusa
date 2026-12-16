<script setup lang="ts">
import type { SelectProps } from '@nuxt/ui'

/**
 * A signed-in customer's saved addresses, above one of checkout's address forms, see the `shipping-address` and
 * `billing-address` slots of `CheckoutInformation`. Only those in a country of the cart's region are offered. Picking
 * one fills the form below, which the shopper can still change, and "Use a new address" empties it. An empty form
 * starts with the default address for its section, or the newest one when the default can't be used for this cart,
 * or with the account's name when none can.
 *
 * It reads the addresses and changes none: managing them is the account's job, and so are its agent tools, which
 * checkout never registers
 */
const props = defineProps<{
  section: 'shipping' | 'billing'
}>()

const address = defineModel<AddressInput>({ required: true })

const cart = useCart()
const { customer } = useCheckoutCustomer()
const { language } = useLocalization()
const { t } = useI18n()

const countries = useAddressCountries(() => cart.cart.value?.region_id)

const saved = computed(() => customer.value?.addresses ?? [])
const usable = computed(() => usableAddresses(saved.value, countries.value, props.section))

const NEW = 'new'

const same = (a: AddressInput, b: AddressInput) => JSON.stringify(pickAddress(a)) === JSON.stringify(pickAddress(b))

const items = computed(() => [
  ...usable.value.map(saved => ({
    label: [addressName(saved), ...addressLines(saved, language.value)].filter(Boolean).join(', '),
    value: saved.id
  })),
  { label: t('checkoutAccount.saved.new'), value: NEW }
])

// The saved address the form holds, if any: a change to the form makes it a new one
const selected = computed({
  get: () => usable.value.find(saved => same(saved, address.value))?.id ?? NEW,
  set: (id: string) => {
    const picked = usable.value.find(saved => saved.id === id)

    // The form writes into the object it was given, see `AccountAddressForm`: it is changed, never replaced
    Object.assign(address.value, picked ? pickAddress(picked) : { ...pickAddress(), country_code: address.value.country_code })
  }
})

const preselect = () => {
  const first = usable.value[0]
  const { first_name, last_name } = customer.value ?? {}

  if (address.value.address_1) return

  if (first) Object.assign(address.value, pickAddress(first))
  // No saved address to use: the account's name, at least
  else if (!address.value.first_name && !address.value.last_name) Object.assign(address.value, { first_name, last_name })
}

// Before the form sets up, so it starts with the address, on the server render too
preselect()

// The customer can arrive later, like after signing in in another tab
watch(usable, preselect)
</script>

<template>
  <!-- The width is the form's, not the longest address's, which would widen the page on a phone -->
  <div
    v-if="saved.length"
    class="mb-6 [contain:inline-size]"
  >
    <UFormField
      v-if="usable.length"
      :label="$t('checkoutAccount.saved.label')"
    >
      <!-- The list it opens is named like the field, which a listbox needs and Nuxt UI's select doesn't give it. The
        content's other attributes reach the listbox, though its type doesn't list them -->
      <USelect
        v-model="selected"
        :items="items"
        :content="{ 'aria-label': $t('checkoutAccount.saved.label') } as SelectProps['content']"
        :ui="{ itemLabel: 'whitespace-normal' }"
        class="w-full"
      />
    </UFormField>

    <p
      v-else
      class="text-sm text-muted"
    >
      {{ $t('checkoutAccount.saved.none') }}
    </p>
  </div>
</template>
