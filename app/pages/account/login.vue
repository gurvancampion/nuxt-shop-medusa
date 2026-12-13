<script setup lang="ts">
// The sign-in page, where a page that needs a customer sends a visitor who isn't signed in, with that page in
// `redirect`. Only a path of this site is followed back, see `safeRedirectPath`
definePageMeta({
  customer: 'guest'
})

const localePath = useLocalePath()
const route = useRoute()
const toast = useToast()
const { t } = useI18n()

usePageSeo({ title: () => t('signIn.title') })

const redirect = computed(() => safeRedirectPath(route.query.redirect))

const onSignedIn = async () => {
  toast.add({ title: t('signIn.toast.signedIn'), color: 'success' })

  await navigateTo(redirect.value ?? localePath('/account'), { replace: true })
}
</script>

<template>
  <UContainer class="pb-24">
    <UPageHeader
      :title="$t('signIn.title')"
      :description="$t('signIn.description')"
    />

    <div class="mx-auto flex max-w-sm flex-col gap-6">
      <UAlert
        v-if="route.query.reason === 'expired'"
        color="neutral"
        variant="soft"
        icon="i-lucide-clock"
        :description="$t('signIn.expired')"
      />

      <AccountSignInForm @signed-in="onSignedIn" />

      <ULink
        :to="localePath('/account/recover')"
        class="self-center text-sm text-muted link-hover"
      >
        {{ $t('signIn.forgotPassword') }}
      </ULink>

      <USeparator />

      <div class="flex flex-col gap-3 text-center">
        <p class="text-sm text-muted">
          {{ $t('signIn.noAccount') }}
        </p>

        <UButton
          :to="localePath({ path: '/account/register', query: redirect ? { redirect } : {} })"
          color="neutral"
          variant="soft"
          size="xl"
          block
          :label="$t('signIn.createAccount')"
        />
      </div>
    </div>
  </UContainer>
</template>
