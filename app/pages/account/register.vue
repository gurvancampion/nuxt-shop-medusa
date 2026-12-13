<script setup lang="ts">
import type { FormError, FormSubmitEvent } from '@nuxt/ui'

// Creates an account with an email and a password, then signs the new customer in, see `useCustomerSession().register`
definePageMeta({
  customer: 'guest'
})

const { register } = useCustomerSession()
const localePath = useLocalePath()
const route = useRoute()
const toast = useToast()
const { t } = useI18n()

usePageSeo({ title: () => t('signIn.register.title') })

const redirect = computed(() => safeRedirectPath(route.query.redirect))
const signInLink = computed(() => localePath({ path: '/account/login', query: redirect.value ? { redirect: redirect.value } : {} }))

type Schema = { firstName?: string, lastName?: string, email: string, password: string }

const state = reactive<Partial<Schema>>({
  firstName: undefined,
  lastName: undefined,
  email: undefined,
  password: undefined
})

const failure = ref<CustomerAuthFailure>()
const loading = ref(false)

const fields = customerFieldErrors(t)

const validate = (state: Partial<Schema>): FormError[] => [
  ...fields.email('email', state.email),
  ...fields.newPassword('password', state.password)
]

const onSubmit = async ({ data }: FormSubmitEvent<Schema>) => {
  if (loading.value) return

  loading.value = true
  failure.value = undefined

  try {
    failure.value = await register({
      email: data.email.trim(),
      password: data.password,
      firstName: data.firstName?.trim() || undefined,
      lastName: data.lastName?.trim() || undefined
    })
  } finally {
    loading.value = false
  }

  if (failure.value) return

  toast.add({ title: t('signIn.toast.registered'), color: 'success' })

  await navigateTo(redirect.value ?? localePath('/account'), { replace: true })
}
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('signIn.register.title')"
      :description="$t('signIn.register.description')"
    />

    <div class="mx-auto flex max-w-sm flex-col gap-6">
      <UForm
        :validate="validate"
        :state="state"
        :aria-label="$t('signIn.register.title')"
        class="flex flex-col gap-4"
        @submit="onSubmit"
      >
        <UAlert
          v-if="failure"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :description="$t(`signIn.error.${failure}`)"
          :actions="failure === 'created' ? [{ label: $t('signIn.submit'), to: signInLink, color: 'neutral', variant: 'outline' }] : undefined"
          role="alert"
        />

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="$t('signIn.register.firstName')"
            name="firstName"
          >
            <UInput
              v-model="state.firstName"
              autocomplete="given-name"
            />
          </UFormField>

          <UFormField
            :label="$t('signIn.register.lastName')"
            name="lastName"
          >
            <UInput
              v-model="state.lastName"
              autocomplete="family-name"
            />
          </UFormField>
        </div>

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

        <UFormField
          :label="$t('signIn.password')"
          :hint="$t('signIn.validation.passwordLength', { count: PASSWORD_MIN_LENGTH })"
          name="password"
          required
        >
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="new-password"
          />
        </UFormField>

        <UButton
          type="submit"
          size="xl"
          block
          :loading="loading"
          :label="$t('signIn.register.submit')"
          class="mt-1"
        />
      </UForm>

      <USeparator />

      <div class="flex flex-col gap-3 text-center">
        <p class="text-sm text-muted">
          {{ $t('signIn.register.haveAccount') }}
        </p>

        <UButton
          :to="signInLink"
          color="neutral"
          variant="soft"
          size="xl"
          block
          :label="$t('signIn.submit')"
        />
      </div>
    </div>
  </UContainer>
</template>
