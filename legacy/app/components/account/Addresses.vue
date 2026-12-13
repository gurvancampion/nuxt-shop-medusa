<script setup lang="ts">
import type { AddressFieldsFragment } from '#shopify/customer-account'

const props = defineProps<{
  addresses: AddressFieldsFragment[]
  defaultAddressId?: string
}>()

const emit = defineEmits<{
  updated: []
}>()

// The inline form is open when this is set: `true` to add an address, or the address being edited
const form = ref<AddressFieldsFragment | true>()

const open = computed({
  get: () => !!form.value,
  set: (value) => {
    if (!value) form.value = undefined
  }
})

const editing = computed(() => form.value === true ? undefined : form.value)

/**
 * Open the form to add a new address to the account. Use when the user wants to save another shipping address, then
 * fill it in with save_address.
 * @tool
 */
function newAddress() {
  form.value = true
}

/**
 * Open the form to change one of the saved addresses. Use when the user wants to correct or update an address, then
 * fill it in with save_address.
 * @tool
 */
function editAddress(address: AddressFieldsFragment) {
  form.value = address
}

const addresses = computed(() => [...props.addresses].sort((a, b) =>
  Number(b.id === props.defaultAddressId) - Number(a.id === props.defaultAddressId)))
</script>

<template>
  <section>
    <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-2xl/[1.25] font-medium text-highlighted">
          {{ $t('account.addresses.title') }}
        </h2>

        <p class="mt-1.5 text-[15px] text-muted">
          {{ $t('account.addresses.description') }}
        </p>
      </div>

      <UButton
        size="lg"
        icon="i-lucide-plus"
        :label="$t('account.addresses.add')"
        :aria-expanded="form === true"
        aria-controls="account-address-form"
        @click="newAddress"
      />
    </div>

    <AccountAddressForm
      id="account-address-form"
      v-model:open="open"
      :address="editing"
      :is-default="!!editing && editing.id === defaultAddressId"
      @saved="emit('updated')"
    />

    <div
      v-if="addresses.length"
      class="grid gap-4 md:grid-cols-2"
    >
      <AccountAddress
        v-for="address in addresses"
        :key="address.id"
        :address="address"
        :is-default="address.id === defaultAddressId"
        @edit="editAddress(address)"
        @changed="emit('updated')"
      />
    </div>

    <UEmpty
      v-else-if="!open"
      icon="i-lucide-map-pin-off"
      :description="$t('account.addresses.empty')"
    />
  </section>
</template>
