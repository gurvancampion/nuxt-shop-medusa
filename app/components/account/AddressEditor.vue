<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

import * as z from 'zod'

// The account's form to add or change a saved address, around the address form that checkout uses too. It is mounted
// while it is open, so its agent tool only exists then
const props = defineProps<{
  /** The address being edited, or nothing to add one */
  address?: HttpTypes.StoreCustomerAddress
}>()

const emit = defineEmits<{
  close: []
}>()

const { createAddress, updateAddress, loading, isPending } = useAccount()

// Any country the store sells in, and the address's own country if the store no longer does
const storeCountries = useAddressCountries()
const countries = computed(() => [...new Set([...storeCountries.value, ...props.address?.country_code ? [props.address.country_code.toLowerCase()] : []])])

const state = ref<AddressInput>(pickAddress(props.address))

const saving = computed(() => isPending(props.address ? `save:${props.address.id}` : 'save:new'))

const wasDefault = !!props.address && addressDefault(props.address) === 'both'
const isDefault = ref(wasDefault)

const save = async (address: AddressOutput) => {
  // Only a change to the default is sent, see `useAccount`
  const makeDefault = isDefault.value && !wasDefault

  const saved = props.address
    ? await updateAddress(props.address.id, address, makeDefault)
    : await createAddress(address, makeDefault)

  if (saved) emit('close')
}

const section = useTemplateRef('section')

const element = () => section.value?.$el as HTMLElement | undefined

// The form renders above the list rather than next to the Edit button: it comes into view with focus on its first field
onMounted(() => {
  element()?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  element()?.querySelector('input')?.focus({ preventScroll: true })
})

// The agent fills in the form and the visitor saves it, as with `@tool confirm`. The fields are in the address form,
// which checkout uses without any tool, so the tool is declared here
const text = (description: string) => z.string().max(ADDRESS_MAX_LENGTH).optional().describe(description)

useAgentTool(defineAgentTool({
  name: 'save_address',
  description: 'Fill in the address form for the user to save. Use when the user gives an address to add or change, once the form is open. This prepares the action on the page; the user completes it.',
  input: z.object({
    first_name: text('First name'),
    last_name: text('Last name'),
    company: text('Company'),
    phone: text('Phone number'),
    address_1: text('Street address'),
    address_2: text('Apartment, suite, etc.'),
    city: text('City'),
    postal_code: text('Postal code'),
    province: text('State or province code, like CA, or the whole ISO 3166-2 code, like us-ca'),
    country_code: z.enum(countries.value).optional().describe('Country, as a lower-case ISO code'),
    set_default: z.boolean().optional().describe('Make it the default address')
  }).superRefine(({ province, country_code }, context) => {
    // The form's own check, against the country given or the one already in the form
    const error = province ? provinceError(province, country_code ?? state.value.country_code) : undefined

    if (error) {
      context.addIssue({
        code: 'custom',
        path: ['province'],
        message: error === 'zoneCountry'
          ? 'This code is for another country than the address\'s. Give the code for the address\'s country, like CA for us.'
          : 'Not a state or province code. Give the code, like CA, or the whole ISO 3166-2 code, like us-ca.'
      })
    }
  })
}), {
  execute: async ({ set_default, country_code, ...input }) => {
    // A new country clears the province of the previous one, unless one comes with it
    if (country_code && country_code !== state.value.country_code) state.value.province = null

    const country = country_code ?? state.value.country_code
    const province = input.province === undefined ? undefined : toProvinceCode(input.province, country)

    Object.assign(state.value, Object.fromEntries(Object.entries({ country_code, ...input, province }).filter(([, value]) => value !== undefined)))

    if (set_default !== undefined && !wasDefault) isDefault.value = set_default

    await nextTick()

    const submit = element()?.querySelector<HTMLButtonElement>('button[type=submit]')

    submit?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    submit?.focus({ preventScroll: true })

    return JSON.stringify({ status: 'requires_user_action', message: 'Filled in the address form. The user needs to review it and press Save address.' })
  }
})
</script>

<template>
  <UCard
    ref="section"
    as="section"
    aria-labelledby="account-address-form-title"
    :ui="{ body: 'p-6 sm:p-8' }"
    class="mb-8 scroll-mt-24"
  >
    <h3
      id="account-address-form-title"
      class="mb-6 text-xl font-medium text-highlighted"
    >
      {{ address ? $t('account.addresses.edit') : $t('account.addresses.add') }}
    </h3>

    <AccountAddressForm
      v-model="state"
      :countries="countries"
      @submit="save"
    >
      <UCheckbox
        v-model="isDefault"
        color="neutral"
        :disabled="wasDefault"
        :label="$t('account.addresses.setDefault')"
        :ui="{ label: 'text-sm font-normal text-toned' }"
        class="md:col-span-2"
      />

      <div class="flex flex-wrap justify-end gap-3 pt-2 md:col-span-2">
        <UButton
          color="neutral"
          variant="soft"
          size="xl"
          :disabled="saving"
          :label="$t('account.cancel')"
          class="min-w-30"
          @click="emit('close')"
        />

        <UButton
          type="submit"
          size="xl"
          :loading="saving"
          :disabled="loading"
          :label="$t('account.addresses.save')"
          icon="i-lucide-check"
          class="min-w-40"
        />
      </div>
    </AccountAddressForm>
  </UCard>
</template>
