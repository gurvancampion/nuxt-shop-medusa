<script setup lang="ts">
import type { AddressFieldsFragment } from '#shopify/customer-account'

const props = defineProps<{
  address: AddressFieldsFragment
  isDefault?: boolean
}>()

const emit = defineEmits<{
  edit: []
  changed: []
}>()

const { setDefaultAddress, deleteAddress, loading } = useAccount()

const confirming = ref(false)

const short = computed(() => props.address.address1 ?? props.address.formatted[0] ?? '')

const onSetDefault = async () => {
  const { data } = await setDefaultAddress(props.address.id)

  if (data) emit('changed')
}

const onDelete = async () => {
  const { data } = await deleteAddress({ addressId: props.address.id })

  if (!data) return

  confirming.value = false

  emit('changed')
}
</script>

<template>
  <UCard
    as="article"
    :ui="{ body: 'flex h-full flex-col gap-4' }"
  >
    <div class="flex min-h-6 items-center justify-between gap-3">
      <h3 class="text-[15px] font-medium text-highlighted">
        {{ [address.firstName, address.lastName].filter(Boolean).join(' ') || $t('account.addresses.title') }}
      </h3>

      <UBadge
        v-if="isDefault"
        color="neutral"
        variant="soft"
        :label="$t('account.addresses.default')"
      />
    </div>

    <address class="grow text-sm/[1.7] text-muted not-italic">
      <span
        v-for="line in address.formatted"
        :key="line"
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
        v-if="!isDefault"
        color="neutral"
        variant="ghost"
        icon="i-lucide-star"
        :loading="loading"
        :label="$t('account.addresses.setDefault')"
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
      :description="$t('account.addresses.confirm.description')"
      :ui="{ title: 'text-lg' }"
    >
      <template #footer>
        <div class="flex w-full flex-wrap justify-end gap-3">
          <UButton
            color="neutral"
            variant="soft"
            size="xl"
            :disabled="loading"
            :label="$t('account.cancel')"
            class="min-w-30"
            @click="confirming = false"
          />

          <UButton
            color="error"
            size="xl"
            :loading="loading"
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
