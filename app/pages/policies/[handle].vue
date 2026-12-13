<script setup lang="ts">
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()
const { language } = useLocalization()

const handle = computed(() => route.params.handle as string)

// The policy with its parsed markdown, and every policy for the side navigation, read on the server, see
// `server/api/content/`
const { data, error } = await useFetch(() => `/api/content/policies/${encodeURIComponent(handle.value)}`, {
  key: localizedKey('policy', handle),
  query: { language }
})

if (error.value) throw toContentError(error.value, t('error.policy'))

const policy = computed(() => data.value?.policy)

const links = computed(() => [
  { label: t('policies.title'), type: 'label' as const },
  ...data.value?.policies.map(item => ({
    label: item.title,
    to: localePath(`/policies/${item.handle}`)
  })) ?? []
])

usePageSeo({
  title: () => policy.value?.title,
  description: () => policy.value?.description || t('policies.description')
})
</script>

<template>
  <UContainer class="pb-30">
    <ContentHeader
      as="header"
      :title="policy?.title"
      :ui="{ root: 'pb-14' }"
    />

    <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,680px)_minmax(0,1fr)] lg:gap-x-16">
      <div class="hidden lg:block justify-self-end w-50">
        <UNavigationMenu
          :items="links"
          orientation="vertical"
          color="neutral"
          :aria-label="$t('policies.title')"
          class="sticky top-24"
        />
      </div>

      <!-- A policy that isn't translated is in the default language -->
      <ContentBody
        v-if="policy"
        :value="policy.body"
        :lang="policy.language !== language ? policy.language : undefined"
        class="mx-auto w-full max-w-170 lg:mx-0"
      />
    </div>
  </UContainer>
</template>
