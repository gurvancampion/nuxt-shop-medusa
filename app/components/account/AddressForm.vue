<script setup lang="ts">
import type { FormError, FormInputEvents, FormSubmitEvent, SelectProps } from '@nuxt/ui'

import * as z from 'zod'

/**
 * The fields of an address, for the account and for checkout. It saves nothing and assumes no customer: the caller
 * decides what a submit does, which countries are offered and which fields are required.
 *
 * - On its own it is a form: `@submit` gets the address ready for Medusa, see `AddressOutput`. Buttons go in
 *   the default slot, inside the form.
 * - With `nested` and a `name`, it attaches to a parent `UForm` whose state holds the same object under that name, like
 *   checkout's shipping and billing addresses. The parent's submit validates it, and its data holds the address ready
 *   for Medusa under that name, whether or not the parent has a schema of its own.
 *
 * Either way, once the address is valid, the form writes it back into `v-model` ready for Medusa: trimmed, `null`
 * when empty, the province as an ISO 3166-2 code. `validate()` does the same and gives the address.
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
  /**
   * When a field's errors update, see `UForm`: by default as the visitor types, leaves the field or changes it. A form
   * whose submit button sits right under the fields, like checkout's, can leave out `blur` and `change`: an error line
   * that shows or goes when the field loses the focus to the button moves the button between the press and the
   * release, and the click is lost
   */
  validateOn?: FormInputEvents[]
}>(), {
  required: () => [],
  section: undefined,
  name: undefined,
  validateOn: undefined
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

// Text fields: trimmed, and `null` when empty, which removes the value of a saved address. `check` only sees a value,
// and gives the error to show, if any
const text = (field: string, check?: (value: string) => string | undefined) => {
  const value = z.string(requiredError).trim().max(ADDRESS_MAX_LENGTH, tooLong).superRefine((value, context) => {
    const error = value ? check?.(value) : undefined

    if (error) context.addIssue({ code: 'custom', message: error })
  })

  return isRequired(field)
    ? value.refine(value => !!value, requiredError)
    : value.optional().nullable().transform(value => value || null)
}

// The subdivision's code, like `CA`, or its whole ISO 3166-2 code for the address's country, like `us-ca`
const provinceCheck = (value: string) => {
  const error = provinceError(value, address.value.country_code)

  return error && t(`account.addresses.fields.${error}`)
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

// The province field shows the code people write, like `CA`, and the address keeps Medusa's `us-ca`. While the visitor
// types, the address holds what they typed, as they typed it: it becomes a code when they leave the field, or when the
// form is submitted. A value set from outside, like a saved address or an agent's, shows as its code
const provinceText = ref('')
let typedProvince: string | null | undefined

watch(() => [address.value.province, address.value.country_code] as const, ([province, country]) => {
  if (province === typedProvince && province) return

  provinceText.value = provinceLabel(province, country) ?? ''
}, { immediate: true })

const onProvinceInput = (value: string) => {
  provinceText.value = value
  typedProvince = value || null
  address.value.province = typedProvince
}

const onProvinceBlur = () => {
  const value = provinceText.value.trim()

  if (value && !provinceError(value, address.value.country_code)) {
    typedProvince = undefined
    address.value.province = toProvinceCode(value, address.value.country_code)
    provinceText.value = provinceLabel(address.value.province, address.value.country_code) ?? ''
  }
}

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

// The outer form only validates when the whole form is, by its own submit, a parent's, or `validate()`: the fields
// report to the inner one as the visitor types. So this is when the address, once valid, is written back ready for
// Medusa, which hands it to a parent form whatever that form's schema
const writeBack = (state: AddressInput): FormError[] => {
  const result = schema.value.safeParse(state)

  if (result.success) {
    typedProvince = undefined
    Object.assign(address.value, result.data)
  }

  // The inner form reports the errors
  return []
}

const form = useTemplateRef('form')

defineExpose({
  /** Validates the fields and shows their errors, then gives the address ready for Medusa, or nothing */
  validate: async (): Promise<AddressOutput | undefined> =>
    await form.value?.validate({ nested: true, transform: true, silent: true }) || undefined
})
</script>

<template>
  <UForm
    ref="form"
    :state="nested ? undefined : address"
    :nested="nested"
    :name="name"
    :validate="writeBack"
    :validate-on="validateOn"
    :disabled="disabled"
    @submit="onSubmit"
  >
    <UForm
      nested
      :schema="schema"
      :validate-on="validateOn"
      :disabled="disabled"
      class="grid gap-x-4 gap-y-5 md:grid-cols-2"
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
        <!-- The list it opens is named like the field, see `CheckoutSavedAddress` -->
        <USelect
          v-model="fields.country_code.value"
          :items="countryItems"
          :content="{ 'aria-label': $t('account.addresses.fields.country') } as SelectProps['content']"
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
          :model-value="provinceText"
          :autocomplete="autocomplete('address-level1')"
          class="w-full"
          @update:model-value="onProvinceInput(String($event ?? ''))"
          @blur="onProvinceBlur"
        />
      </UFormField>

      <slot />
    </UForm>
  </UForm>
</template>
