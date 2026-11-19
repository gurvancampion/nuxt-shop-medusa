<script setup lang="ts">
import type { FormError, FormSubmitEvent } from '@nuxt/ui'

const { isEnabled, isLoggedIn, login, logout } = useCustomerAccountSession()
const { language } = useLocalization()
const localePath = useLocalePath()
const route = useRoute()
const toast = useToast()
const { t } = useI18n()

type Schema = { email?: string }

// A function rather than a schema, so the header doesn't load a validation library for one optional field
const validate = (state: Partial<Schema>): FormError[] => state.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email)
  ? [{ name: 'email', message: t('account.invalidEmail') }]
  : []

const state = reactive<Partial<Schema>>({
  email: undefined
})

const open = ref(false)

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  const returnToOrders = event.submitter?.hasAttribute('data-return-to-orders') ?? false

  await login({
    loginHint: event.data.email || undefined,
    locale: language.value,
    returnTo: localePath(returnToOrders ? '/account/orders' : '/account')
  })
}

watch(() => route.path, () => open.value = false)

onMounted(() => {
  if (route.query.login !== 'failed') return

  toast.add({
    title: t('account.toast.error.login'),
    description: t('account.toast.error.tryAgain'),
    color: 'error'
  })
})
</script>

<template>
  <UPopover
    v-if="isEnabled"
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8 }"
    :ui="{
      content: 'w-80 max-w-[calc(100vw-2rem)] rounded-lg'
    }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :icon="isLoggedIn ? 'i-lucide-user-round-check' : 'i-lucide-user-round'"
      square
      :aria-label="$t('account.label')"
    />

    <template #content>
      <div class="p-6">
        <div class="mb-5 flex items-start justify-between gap-4">
          <p class="text-[15px] font-medium text-highlighted">
            {{ isLoggedIn ? $t('account.menu.title') : $t('account.signIn.title') }}
          </p>

          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            square
            :aria-label="$t('account.menu.close')"
            :ui="{ leadingIcon: 'size-4' }"
            class="-me-2 -mt-1.5 size-8 justify-center text-muted hover:text-highlighted"
            @click="open = false"
          />
        </div>

        <UForm
          v-if="!isLoggedIn"
          :validate="validate"
          :state="state"
          class="flex flex-col gap-3"
          @submit="onSubmit"
        >
          <UFormField name="email">
            <UInput
              v-model="state.email"
              inputmode="email"
              autocomplete="email"
              :placeholder="$t('account.profile.email')"
              :aria-label="$t('account.profile.email')"
            />
          </UFormField>

          <UButton
            type="submit"
            size="xl"
            block
            :label="$t('account.signIn.action')"
            class="mt-1"
          />

          <UButton
            type="submit"
            color="neutral"
            variant="soft"
            size="xl"
            block
            :label="$t('account.menu.orders')"
            data-return-to-orders
          />
        </UForm>

        <div
          v-else
          class="flex flex-col gap-3"
        >
          <UButton
            :to="localePath('/account/orders')"
            size="xl"
            block
            :label="$t('account.menu.orders')"
          />

          <UButton
            :to="localePath('/account/profile')"
            color="neutral"
            variant="soft"
            size="xl"
            block
            :label="$t('account.menu.profile')"
          />

          <UButton
            color="error"
            variant="soft"
            size="xl"
            block
            icon="i-lucide-log-out"
            :label="$t('account.logout')"
            @click="logout()"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>
