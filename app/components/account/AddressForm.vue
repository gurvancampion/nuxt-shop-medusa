<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'

import * as z from 'zod'

/**
 * The fields of an address, for the account and for checkout. It saves nothing and assumes no customer: the caller
 * decides what a submit does, which countries are offered and which fields are required.
 *
 * - On its own it is a form: `@submit` gets the address ready for Medusa, see `AddressOutput`. Buttons go in
 *   the default slot, inside the form.
 * - With `nested` and a `name`, it attaches to a parent `UForm` whose state holds the same object under that name, like
 *   checkout's shipping and billing addresses. The parent's submit validates it, and its data holds the address ready
 *   for Medusa under that name.
 */
const props = withDefaults(defineProps<{
  /** The countries to offer, as lower-case ISO codes like `fr`, see `useAddressCountries` */
  countries: string[]
  /** Fields required on top of the street, the city and the country */
  required?: Array<'first_name' | 'last_name' | 'company' | 'phone' | 'postal_code' | 'province'>
  /** The `autocomplete` section of the fields, so the browser fills a shipping and a billing address separately */
  section?: 'shipping' | 'billing'
  /** Attach to the parent form, under `name` in its state */
  nested?: boolean
  name?: string
  disabled?: boolean
}>(), {
  required: () => [],
  section: undefined,
  name: undefined
})

const emit = defineEmits<{
  submit: [address: AddressOutput]
}>()

/** The address being edited. The form writes into it and never replaces it, so a parent form can hold the same object */
const address = defineModel<AddressInput>({ required: true })

const { language, country } = useLocalization()
const { t } = useI18n()

const countryItems = computed(() => {
  const names = new Intl.DisplayNames([language.value], { type: 'region' })

  return props.countries
    .map(code => ({ label: names.of(code.toUpperCase()) ?? code.toUpperCase(), value: code.toLowerCase() }))
    .sort((a, b) => a.label.localeCompare(b.label, language.value))
})

const isRequired = (field: string) => (props.required as string[]).includes(field)

const requiredError = { error: () => t('account.addresses.fields.required') }
const tooLong = { error: () => t('account.addresses.fields.tooLong') }

// Text fields: trimmed, and `null` when empty, which removes the value of a saved address. `check` only sees a value
const text = (field: string, check?: { test: (value: string) => boolean, error: () => string }) => {
  const value = z.string(requiredError).trim().max(ADDRESS_MAX_LENGTH, tooLong)
    .refine(value => !value || !check || check.test(value), { error: () => check?.error() })

  return isRequired(field)
    ? value.refine(value => !!value, requiredError)
    : value.optional().nullable().transform(value => value || null)
}

// The subdivision's code, like `CA`, or Medusa's whole ISO 3166-2 code, like `us-ca`
const provinceCheck = {
  test: (value: string) => /^(?:[a-z]{2}-)?[a-z0-9]{1,3}$/i.test(value),
  error: () => t('account.addresses.fields.zoneInvalid')
}

const schema = computed(() => z.object({
  first_name: text('first_name'),
  last_name: text('last_name'),
  company: text('company'),
  phone: text('phone'),
  address_1: z.string(requiredError).trim().min(1, requiredError).max(ADDRESS_MAX_LENGTH, tooLong),
  address_2: text('address_2'),
  city: z.string(requiredError).trim().min(1, requiredError).max(ADDRESS_MAX_LENGTH, tooLong),
  postal_code: text('postal_code'),
  province: text('province', provinceCheck),
  country_code: z.string(requiredError).refine(value => props.countries.some(code => code.toLowerCase() === value.toLowerCase()), requiredError)
}).transform(({ country_code, province, ...rest }) => ({
  ...rest,
  country_code: country_code.toLowerCase(),
  province: toProvinceCode(province, country_code)
})))

// The province field shows the code people write, like `CA`, and keeps Medusa's `us-ca` in the address
const province = computed({
  get: () => provinceLabel(address.value.province, address.value.country_code) ?? '',
  set: (value: string) => {
    address.value.province = value || null
  }
})

// A field that holds `null`, like a saved address's empty company, shows as empty
const field = <K extends keyof AddressInput>(key: K) => computed({
  get: () => address.value[key] ?? undefined,
  set: (value?: string | null) => {
    address.value[key] = value ?? null
  }
})

const fields = {
  first_name: field('first_name'),
  last_name: field('last_name'),
  company: field('company'),
  phone: field('phone'),
  address_1: field('address_1'),
  address_2: field('address_2'),
  city: field('city'),
  postal_code: field('postal_code'),
  country_code: field('country_code')
}

// A new address starts in the visitor's country when it is offered, or the only country offered
watch(() => props.countries, (countries) => {
  if (address.value.country_code) return

  const offered = countries.map(code => code.toLowerCase())

  address.value.country_code = offered.includes(country.value) ? country.value : offered.length === 1 ? offered[0] : null
}, { immediate: true })

const autocomplete = (token: string) => props.section ? `${props.section} ${token}` : token

const onSubmit = (event: FormSubmitEvent<AddressOutput>) => emit('submit', event.data)

const form = useTemplateRef('form')

defineExpose({
  /** Validates the fields and shows their errors, then gives the address ready for Medusa, or nothing */
  validate: async () => await form.value?.validate({ transform: true, silent: true }) || undefined
})
</script>

<template>
  <UForm
    ref="form"
    :schema="schema"
    :state="nested ? undefined : address"
    :nested="nested"
    :name="name"
    :disabled="disabled"
    class="grid gap-x-4 gap-y-5 md:grid-cols-2"
    @submit="onSubmit"
  >
    <UFormField
      :label="$t('account.addresses.fields.firstName')"
      name="first_name"
      :required="isRequired('first_name')"
    >
      <UInput
        v-model="fields.first_name.value"
        :autocomplete="autocomplete('given-name')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.lastName')"
      name="last_name"
      :required="isRequired('last_name')"
    >
      <UInput
        v-model="fields.last_name.value"
        :autocomplete="autocomplete('family-name')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.company')"
      name="company"
      :required="isRequired('company')"
    >
      <UInput
        v-model="fields.company.value"
        :autocomplete="autocomplete('organization')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.phone')"
      name="phone"
      :required="isRequired('phone')"
    >
      <UInput
        v-model="fields.phone.value"
        type="tel"
        :autocomplete="autocomplete('tel')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.address1')"
      name="address_1"
      required
      class="md:col-span-2"
    >
      <UInput
        v-model="fields.address_1.value"
        :autocomplete="autocomplete('address-line1')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.address2')"
      name="address_2"
      class="md:col-span-2"
    >
      <UInput
        v-model="fields.address_2.value"
        :autocomplete="autocomplete('address-line2')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.city')"
      name="city"
      required
    >
      <UInput
        v-model="fields.city.value"
        :autocomplete="autocomplete('address-level2')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.zip')"
      name="postal_code"
      :required="isRequired('postal_code')"
    >
      <UInput
        v-model="fields.postal_code.value"
        :autocomplete="autocomplete('postal-code')"
        class="w-full"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.country')"
      name="country_code"
      required
    >
      <USelect
        v-model="fields.country_code.value"
        :items="countryItems"
        :autocomplete="autocomplete('country')"
        class="w-full"
        @update:model-value="address.province = null"
      />
    </UFormField>

    <UFormField
      :label="$t('account.addresses.fields.zone')"
      name="province"
      :hint="$t('account.addresses.fields.zoneHint')"
      :required="isRequired('province')"
    >
      <UInput
        v-model="province"
        :autocomplete="autocomplete('address-level1')"
        class="w-full"
      />
    </UFormField>

    <slot />
  </UForm>
</template>
