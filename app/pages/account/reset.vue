<script setup lang="ts">
import type { FormError, FormSubmitEvent } from '@nuxt/ui'

// Sets a new password from the link of a reset email, like `/account/reset#token=...`. The token is in the URL's
// fragment, which the browser never sends to a server, so it stays out of request logs and `Referer` headers. The page
// takes it once mounted and removes it from the address bar and the router
definePageMeta({
  customer: 'any'
})

const { resetPassword } = useCustomerSession()
const localePath = useLocalePath()
const router = useRouter()
const route = useRoute()
const { t } = useI18n()

usePageSeo({ title: () => t('signIn.reset.title') })

// Only the browser can read the token, so the form stays disabled without JavaScript, and says so. The `<noscript>` is
// HTML that Vue renders but doesn't hydrate: a browser running JavaScript reads a `<noscript>`'s content as text, where
// Vue would look for elements
const noscript = computed(() => {
  const text = t('signIn.reset.noscript').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  return `<noscript><p class="rounded-lg bg-elevated/50 px-4 py-3 text-sm text-default">${text}</p></noscript>`
})

// Kept in the component only, never in the page's state or payload
const token = shallowRef<string>()
const mounted = ref(false)

onMounted(async () => {
  token.value = new URLSearchParams(location.hash.slice(1)).get('token') || undefined
  mounted.value = true

  if (route.hash) await router.replace({ path: route.path, query: route.query, hash: '' })
})

type Schema = { password: string, confirm: string }

const state = reactive<Partial<Schema>>({
  password: undefined,
  confirm: undefined
})

const failure = ref<CustomerAuthFailure>()
const done = ref(false)
const loading = ref(false)

const fields = customerFieldErrors(t)

const validate = (state: Partial<Schema>): FormError[] => [
  ...fields.newPassword('password', state.password),
  ...(state.confirm === state.password ? [] : [{ name: 'confirm', message: t('signIn.validation.passwordMatch') }])
]

const onSubmit = async ({ data }: FormSubmitEvent<Schema>) => {
  if (!token.value || loading.value) return

  loading.value = true
  failure.value = undefined

  try {
    failure.value = await resetPassword(token.value, data.password)
  } finally {
    loading.value = false
  }

  state.password = undefined
  state.confirm = undefined

  if (failure.value) return

  token.value = undefined
  done.value = true
}
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('signIn.reset.title')"
      :description="done ? undefined : $t('signIn.reset.description')"
    />

    <div class="mx-auto flex max-w-sm flex-col gap-6">
      <!-- eslint-disable vue/no-v-html -- the page's own message, escaped -->
      <div
        class="contents"
        v-html="noscript"
      />
      <!-- eslint-enable vue/no-v-html -->

      <template v-if="done">
        <UAlert
          color="success"
          variant="soft"
          icon="i-lucide-circle-check"
          :description="$t('signIn.reset.done')"
          role="status"
        />

        <UButton
          :to="localePath('/account/login')"
          size="xl"
          block
          :label="$t('signIn.submit')"
        />
      </template>

      <template v-else-if="mounted && (!token || failure === 'invalid')">
        <UAlert
          color="error"
          variant="soft"
          icon="i-lucide-link-2-off"
          :description="$t(token ? 'signIn.reset.invalid' : 'signIn.reset.missing')"
          role="alert"
        />

        <UButton
          :to="localePath('/account/recover')"
          size="xl"
          block
          :label="$t('signIn.reset.requestNew')"
        />
      </template>

      <!-- Disabled until the page has read the token -->
      <UForm
        v-else
        :validate="validate"
        :state="state"
        :disabled="!mounted"
        :aria-label="$t('signIn.reset.title')"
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
          :label="$t('signIn.reset.password')"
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

        <UFormField
          :label="$t('signIn.reset.confirm')"
          name="confirm"
          required
        >
          <UInput
            v-model="state.confirm"
            type="password"
            autocomplete="new-password"
          />
        </UFormField>

        <UButton
          type="submit"
          size="xl"
          block
          :loading="loading"
          :disabled="!mounted"
          :label="$t('signIn.reset.submit')"
          class="mt-1"
        />
      </UForm>
    </div>
  </UContainer>
</template>
