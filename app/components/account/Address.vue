<script setup lang="ts">
import type { HttpTypes } from '@medusajs/types'

const props = defineProps<{
  address: HttpTypes.StoreCustomerAddress
}>()

const emit = defineEmits<{
  edit: []
}>()

const { setDefaultAddress, deleteAddress, loading, isPending } = useAccount()
const { language } = useLocalization()

const confirming = ref(false)

const lines = computed(() => [...addressLines(props.address, language.value), props.address.phone].filter(Boolean))

const short = computed(() => props.address.address_1 ?? lines.value[0] ?? '')

// The account's default is the default for shipping and billing. An address that is only one of them, set elsewhere
// like in the admin, says which
const isDefault = computed(() => addressDefault(props.address))

const onSetDefault = () => setDefaultAddress(props.address.id)

const onDelete = async () => {
  if (!await deleteAddress(props.address.id)) return

  confirming.value = false
}
</script>

<template>
  <UCard
    as="article"
    :ui="{ body: 'flex h-full flex-col gap-4' }"
  >
    <div class="flex min-h-6 items-center justify-between gap-3">
      <h3 class="text-[15px] font-medium text-highlighted">
        {{ addressName(address) || $t('account.addresses.title') }}
      </h3>

      <UBadge
        v-if="isDefault"
        color="neutral"
        variant="soft"
        :label="$t(isDefault === 'both' ? 'account.addresses.default' : `account.addresses.default${isDefault === 'shipping' ? 'Shipping' : 'Billing'}`)"
      />
    </div>

    <address class="grow text-sm/[1.7] text-muted not-italic">
      <span
        v-for="(line, index) in lines"
        :key="index"
        class="block"
      >
        {{ line }}
      </span>
    </address>

    <div class="flex flex-wrap gap-2">
      <UButton
        color="neutral"
        variant="soft"
        icon="i-lucide-pencil"
        :label="$t('account.addresses.edit')"
        :aria-label="$t('account.addresses.editLabel', { address: short })"
        size="sm"
        @click="emit('edit')"
      />

      <UButton
        v-if="isDefault !== 'both'"
        color="neutral"
        variant="ghost"
        icon="i-lucide-star"
        :loading="isPending(`default:${address.id}`)"
        :disabled="loading"
        :label="$t('account.addresses.setDefault')"
        :aria-label="$t('account.addresses.setDefaultLabel', { address: short })"
        size="sm"
        class="text-toned hover:text-highlighted"
        @click="onSetDefault"
      />

      <UButton
        color="error"
        variant="ghost"
        icon="i-lucide-trash-2"
        :label="$t('account.addresses.delete')"
        :aria-label="$t('account.addresses.deleteLabel', { address: short })"
        size="sm"
        class="hover:bg-error/8"
        @click="confirming = true"
      />
    </div>

    <UModal
      v-model:open="confirming"
      :title="$t('account.addresses.confirm.title')"
      :description="$t(isDefault ? 'account.addresses.confirm.defaultDescription' : 'account.addresses.confirm.description')"
      :ui="{ title: 'text-lg' }"
    >
      <template #footer>
        <div class="flex w-full flex-wrap justify-end gap-3">
          <UButton
            color="neutral"
            variant="soft"
            size="xl"
            :disabled="isPending(`delete:${address.id}`)"
            :label="$t('account.cancel')"
            class="min-w-30"
            @click="confirming = false"
          />

          <UButton
            color="error"
            size="xl"
            :loading="isPending(`delete:${address.id}`)"
            :disabled="loading"
            :label="$t('account.addresses.delete')"
            icon="i-lucide-trash-2"
            class="min-w-30"
            @click="onDelete"
          />
        </div>
      </template>
    </UModal>
  </UCard>
</template>
