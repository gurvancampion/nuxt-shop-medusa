<script setup lang="ts">
const emit = defineEmits<{ close: [] }>()

const { signedIn, ready, signOut } = useCustomerSession()
const localePath = useLocalePath()
const toast = useToast()
const { t } = useI18n()

// The session changes as soon as the token is stored, which swaps the form out before it could tell the panel. Only a
// change once the session has been read is a sign-in: on a cached page, reading it after hydration isn't one
watch([signedIn, ready], ([now], [before, wasReady]) => {
  if (!now || before || !wasReady) return

  toast.add({ title: t('signIn.toast.signedIn'), color: 'success' })

  emit('close')
})

const onSignOut = async () => {
  emit('close')

  await signOut()

  toast.add({ title: t('signIn.toast.signedOut'), color: 'success' })
}
</script>

<template>
  <div class="p-6">
    <div class="mb-5 flex items-start justify-between gap-4">
      <p class="text-[15px] font-medium text-highlighted">
        {{ signedIn ? $t('account.menu.title') : $t('account.signIn.title') }}
      </p>

      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-x"
        square
        :aria-label="$t('account.menu.close')"
        :ui="{ leadingIcon: 'size-4' }"
        class="-me-2 -mt-1.5 size-8 justify-center text-muted hover:text-highlighted"
        @click="emit('close')"
      />
    </div>

    <template v-if="!signedIn">
      <AccountSignInForm />

      <div class="mt-4 flex flex-col gap-3">
        <UButton
          :to="localePath('/account/register')"
          color="neutral"
          variant="soft"
          size="xl"
          block
          :label="$t('signIn.createAccount')"
        />

        <ULink
          :to="localePath('/account/recover')"
          class="self-center text-sm text-muted link-hover"
        >
          {{ $t('signIn.forgotPassword') }}
        </ULink>
      </div>
    </template>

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
        @click="onSignOut"
      />
    </div>
  </div>
</template>
