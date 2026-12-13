<script setup lang="ts">
import type { FormError, FormSubmitEvent } from '@nuxt/ui'

// The email and password form of the header's panel and of the sign-in page
const emit = defineEmits<{ signedIn: [] }>()

const { signIn } = useCustomerSession()
const { t } = useI18n()

type Schema = { email: string, password: string }

const state = reactive<Partial<Schema>>({
  email: undefined,
  password: undefined
})

const failure = ref<CustomerAuthFailure>()
const loading = ref(false)

const fields = customerFieldErrors(t)

const validate = (state: Partial<Schema>): FormError[] => [
  ...fields.email('email', state.email),
  ...fields.required('password', state.password)
]

const onSubmit = async ({ data }: FormSubmitEvent<Schema>) => {
  // A second submit before the first has answered, like a double Enter, sends nothing
  if (loading.value) return

  loading.value = true
  failure.value = undefined

  try {
    failure.value = await signIn({ email: data.email.trim(), password: data.password })
  } finally {
    loading.value = false
  }

  state.password = undefined

  if (!failure.value) emit('signedIn')
}
</script>

<template>
  <UForm
    :validate="validate"
    :state="state"
    :aria-label="$t('signIn.title')"
    class="flex flex-col gap-4"
    @submit="onSubmit"
  >
    <UAlert
      v-if="failure"
      color="error"
      variant="soft"
      icon="i-lucide-circle-alert"
      :description="$t(`signIn.error.${failure}`)"
      role="alert"
    />

    <UFormField
      :label="$t('signIn.email')"
      name="email"
      required
    >
      <UInput
        v-model="state.email"
        inputmode="email"
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
      />
    </UFormField>

    <UFormField
      :label="$t('signIn.password')"
      name="password"
      required
    >
      <UInput
        v-model="state.password"
        type="password"
        autocomplete="current-password"
      />
    </UFormField>

    <UButton
      type="submit"
      size="xl"
      block
      :loading="loading"
      :label="$t('signIn.submit')"
      class="mt-1"
    />
  </UForm>
</template>
