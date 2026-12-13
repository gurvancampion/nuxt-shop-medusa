<script setup lang="ts">
import type { FormError, FormSubmitEvent } from '@nuxt/ui'

// Asks for a password reset link. The answer is the same whether the email has an account or not, so the page never
// tells who has one. Sending the email is the backend's job, the demo backend logs the link instead
definePageMeta({
  customer: 'any'
})

const { requestPasswordReset } = useCustomerSession()
const localePath = useLocalePath()
const { t } = useI18n()

usePageSeo({ title: () => t('signIn.recover.title') })

type Schema = { email: string }

const state = reactive<Partial<Schema>>({
  email: undefined
})

// The address the link was asked for, once the backend has taken the request
const sentTo = ref<string>()
const failed = ref(false)
const loading = ref(false)

const fields = customerFieldErrors(t)

const validate = (state: Partial<Schema>): FormError[] => fields.email('email', state.email)

const onSubmit = async ({ data }: FormSubmitEvent<Schema>) => {
  if (loading.value) return

  const email = data.email.trim()

  loading.value = true
  failed.value = false

  try {
    if (await requestPasswordReset(email)) sentTo.value = email
    else failed.value = true
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('signIn.recover.title')"
      :description="sentTo ? undefined : $t('signIn.recover.description')"
    />

    <div class="mx-auto flex max-w-sm flex-col gap-6">
      <UAlert
        v-if="sentTo"
        color="success"
        variant="soft"
        icon="i-lucide-mail-check"
        :description="$t('signIn.recover.sent', { email: sentTo })"
        role="status"
      />

      <UForm
        v-else
        :validate="validate"
        :state="state"
        :aria-label="$t('signIn.recover.title')"
        class="flex flex-col gap-4"
        @submit="onSubmit"
      >
        <UAlert
          v-if="failed"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :description="$t('signIn.error.error')"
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
            autocomplete="email"
            autocapitalize="off"
            spellcheck="false"
          />
        </UFormField>

        <UButton
          type="submit"
          size="xl"
          block
          :loading="loading"
          :label="$t('signIn.recover.submit')"
          class="mt-1"
        />
      </UForm>

      <ULink
        :to="localePath('/account/login')"
        class="self-center text-sm text-muted link-hover"
      >
        {{ $t('signIn.backToSignIn') }}
      </ULink>
    </div>
  </UContainer>
</template>
