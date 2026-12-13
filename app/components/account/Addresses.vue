<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

const props = defineProps<{
  addresses: HttpTypes.StoreCustomerAddress[]
}>()

// The inline form is open when this is set: `true` to add an address, or the address being edited
const form = ref<HttpTypes.StoreCustomerAddress | true>()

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
function editAddress(address: HttpTypes.StoreCustomerAddress) {
  form.value = address
}

// The default first, then the newest
const addresses = computed(() => [...props.addresses].sort((a, b) =>
  Number(!!b.is_default_shipping) - Number(!!a.is_default_shipping)
  || Number(!!b.is_default_billing) - Number(!!a.is_default_billing)
  || b.created_at.localeCompare(a.created_at)))

// An address deleted while its form is open, from another tab for example, closes the form
watch(() => props.addresses, (list) => {
  if (editing.value && !list.some(address => address.id === editing.value!.id)) form.value = undefined
})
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

    <!-- Keyed by the address, so switching to another one starts from its values -->
    <AccountAddressEditor
      v-if="form"
      id="account-address-form"
      :key="editing?.id ?? 'new'"
      :address="editing"
      @close="form = undefined"
    />

    <div
      v-if="addresses.length"
      class="grid gap-4 md:grid-cols-2"
    >
      <AccountAddress
        v-for="address in addresses"
        :key="address.id"
        :address="address"
        @edit="editAddress(address)"
      />
    </div>

    <UEmpty
      v-else-if="!form"
      icon="i-lucide-map-pin-off"
      :description="$t('account.addresses.empty')"
    />
  </section>
</template>
