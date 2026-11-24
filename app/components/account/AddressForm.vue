<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { AddressFieldsFragment } from '#shopify/customer-account'

import * as z from 'zod'

const props = defineProps<{
  address?: AddressFieldsFragment
  isDefault?: boolean
}>()

const emit = defineEmits<{
  saved: []
}>()

const open = defineModel<boolean>('open', { default: false })

const { createAddress, updateAddress, loading } = useAccount()
const { country } = useLocalization()
const { t } = useI18n()

const countries = useCountries()

// Same limits as the shared schema, with messages people can read
const required = { error: () => t('account.addresses.fields.required') }
const requiredText = (max: number) => z.string(required).trim().min(1, required).max(max)

const schema = customerAddressInputSchema.extend({
  address1: requiredText(255),
  city: requiredText(255),
  defaultAddress: z.boolean().optional()
})

type Schema = z.output<typeof schema>

const state = reactive<Partial<z.input<typeof schema>>>({})

const reset = () => {
  state.firstName = props.address?.firstName ?? undefined
  state.lastName = props.address?.lastName ?? undefined
  state.company = props.address?.company ?? undefined
  state.address1 = props.address?.address1 ?? undefined
  state.address2 = props.address?.address2 ?? undefined
  state.city = props.address?.city ?? undefined
  state.zip = props.address?.zip ?? undefined
  state.countryCode = props.address?.countryCode ?? country.value.toUpperCase()
  state.zoneCode = props.address?.zoneCode ?? undefined
  state.phoneNumber = props.address?.phoneNumber ?? undefined
  state.defaultAddress = props.isDefault || undefined
}

/**
 * Fill in the address form for the user to save. Use when the user gives an address to add or change, once the form
 * is open.
 * @tool confirm
 */
const saveAddress = async ({ data }: FormSubmitEvent<Schema>) => {
  const { defaultAddress, ...address } = data

  const { data: saved } = props.address
    ? await updateAddress({ addressId: props.address.id, address, defaultAddress })
    : await createAddress({ address, defaultAddress })

  if (!saved) return

  open.value = false

  emit('saved')
}

const section = useTemplateRef('section')

// Reset when the form opens or switches to another address, then bring it into view and move focus
// to its first field, since the form renders above the list rather than next to the Edit button
watch([open, () => props.address?.id], async ([value]) => {
  if (!value) return

  reset()

  await nextTick()

  const el = section.value?.$el as HTMLElement | undefined

  el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  el?.querySelector('input')?.focus({ preventScroll: true })
}, { immediate: true })
</script>

<template>
  <UCard
    v-if="open"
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

    <UForm
      :schema="schema"
      :state="state"
      class="grid gap-x-4 gap-y-5 md:grid-cols-2"
      @submit="saveAddress"
    >
      <UFormField
        :label="$t('account.addresses.fields.firstName')"
        name="firstName"
      >
        <UInput
          v-model="state.firstName"
          autocomplete="given-name"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.lastName')"
        name="lastName"
      >
        <UInput
          v-model="state.lastName"
          autocomplete="family-name"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.company')"
        name="company"
      >
        <UInput
          v-model="state.company"
          autocomplete="organization"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.phone')"
        name="phoneNumber"
      >
        <UInput
          v-model="state.phoneNumber"
          type="tel"
          autocomplete="tel"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.address1')"
        name="address1"
        required
        class="md:col-span-2"
      >
        <UInput
          v-model="state.address1"
          autocomplete="address-line1"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.address2')"
        name="address2"
        class="md:col-span-2"
      >
        <UInput
          v-model="state.address2"
          autocomplete="address-line2"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.city')"
        name="city"
        required
      >
        <UInput
          v-model="state.city"
          autocomplete="address-level2"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.zip')"
        name="zip"
      >
        <UInput
          v-model="state.zip"
          autocomplete="postal-code"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.country')"
        name="countryCode"
        required
      >
        <USelectMenu
          v-model="state.countryCode"
          :items="countries"
          value-key="value"
          autocomplete="country"
          @update:model-value="state.zoneCode = undefined"
        />
      </UFormField>

      <UFormField
        :label="$t('account.addresses.fields.zone')"
        name="zoneCode"
        :hint="$t('account.addresses.fields.zoneHint')"
      >
        <UInput
          v-model="state.zoneCode"
          autocomplete="address-level1"
        />
      </UFormField>

      <UCheckbox
        v-model="state.defaultAddress"
        color="neutral"
        :disabled="isDefault"
        :label="$t('account.addresses.setDefault')"
        :ui="{ label: 'text-sm font-normal text-toned' }"
        class="md:col-span-2"
      />

      <div class="flex flex-wrap justify-end gap-3 pt-2 md:col-span-2">
        <UButton
          color="neutral"
          variant="soft"
          size="xl"
          :disabled="loading"
          :label="$t('account.cancel')"
          class="min-w-30"
          @click="open = false"
        />

        <UButton
          type="submit"
          size="xl"
          :loading="loading"
          :label="$t('account.addresses.save')"
          icon="i-lucide-check"
          class="min-w-40"
        />
      </div>
    </UForm>
  </UCard>
</template>
