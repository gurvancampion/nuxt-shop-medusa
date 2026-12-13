<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { HttpTypes } from '@medusajs/types'

import * as z from 'zod'

const props = defineProps<{
  customer: HttpTypes.StoreCustomer
}>()

const { updateProfile, loading } = useAccount()
const { language } = useLocalization()
const { t } = useI18n()

// An empty name is removed, and the greeting falls back to a general welcome
const name = z.string().trim().max(ADDRESS_MAX_LENGTH, { error: () => t('account.addresses.fields.tooLong') }).optional().transform(value => value || null)

const schema = z.object({
  first_name: name,
  last_name: name
})

type Schema = z.output<typeof schema>

const editing = ref(false)
const saved = ref(false)

const state = reactive<Partial<z.input<typeof schema>>>({
  first_name: undefined,
  last_name: undefined
})

const reset = () => {
  state.first_name = props.customer.first_name ?? undefined
  state.last_name = props.customer.last_name ?? undefined
}

/**
 * Open the form to change the name on the account. Use when the user wants to update their first or last name, then
 * fill it in with save_profile.
 * @tool
 */
const editProfile = () => {
  reset()

  saved.value = false
  editing.value = true
}

const defaultAddress = computed(() => props.customer.addresses?.find(address => address.is_default_shipping))

const fields = computed(() => [
  {
    label: t('account.profile.name'),
    value: addressName(props.customer)
  },
  {
    label: t('account.profile.email'),
    value: props.customer.email
  },
  {
    label: t('account.profile.phone'),
    value: props.customer.phone
  },
  {
    label: t('account.profile.address'),
    value: defaultAddress.value && addressLines(defaultAddress.value, language.value).join(', ')
  }
])

/**
 * Fill in the name on the account for the user to save. Use when the user gives a new first or last name, once the
 * form is open.
 * @tool confirm
 */
const saveProfile = async ({ data }: FormSubmitEvent<Schema>) => {
  const customer = await updateProfile(data)

  if (!customer) return

  editing.value = false
  saved.value = true
}

watch(() => props.customer, reset, { immediate: true })
</script>

<template>
  <section>
    <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h2 class="text-2xl/[1.25] font-medium text-highlighted">
        {{ $t('account.profile.title') }}
      </h2>

      <UButton
        v-if="!editing"
        color="neutral"
        variant="soft"
        size="lg"
        icon="i-lucide-pencil"
        :label="$t('account.profile.edit')"
        @click="editProfile"
      />
    </div>

    <UForm
      v-if="editing"
      :schema="schema"
      :state="state"
      :aria-label="$t('account.profile.edit')"
      class="border-t border-default pt-6"
      @submit="saveProfile"
    >
      <div class="grid gap-x-4 gap-y-5 md:grid-cols-2">
        <UFormField
          :label="$t('account.profile.firstName')"
          name="first_name"
        >
          <UInput
            v-model="state.first_name"
            autocomplete="given-name"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="$t('account.profile.lastName')"
          name="last_name"
        >
          <UInput
            v-model="state.last_name"
            autocomplete="family-name"
            class="w-full"
          />
        </UFormField>
      </div>

      <div class="mt-7 flex flex-wrap gap-3">
        <UButton
          type="submit"
          size="xl"
          :loading="loading"
          :label="$t('account.profile.save')"
          class="min-w-40"
        />

        <UButton
          color="neutral"
          variant="soft"
          size="xl"
          :disabled="loading"
          :label="$t('account.cancel')"
          class="min-w-30"
          @click="editing = false"
        />
      </div>
    </UForm>

    <template v-else>
      <dl class="border-t border-default">
        <div
          v-for="field in fields"
          :key="field.label"
          class="grid gap-1 border-b border-default py-5 md:grid-cols-[220px_minmax(0,1fr)] md:gap-4"
        >
          <dt class="text-sm text-muted">
            {{ field.label }}
          </dt>

          <dd
            class="text-[15px] wrap-break-word"
            :class="field.value ? 'text-highlighted' : 'text-muted'"
          >
            {{ field.value || $t('account.profile.empty') }}
          </dd>
        </div>
      </dl>

      <p
        v-if="saved"
        role="status"
        class="mt-5 flex items-center gap-2 text-sm text-toned"
      >
        <span class="size-1.5 shrink-0 rounded-full bg-success" />
        {{ $t('account.profile.toast.updated') }}
      </p>
    </template>

    <p class="mt-6 text-[13px]/[1.6] text-muted">
      {{ $t('account.profile.emailFixed') }}
    </p>
  </section>
</template>
