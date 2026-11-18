<script setup lang="ts">
definePageMeta({
  validate: route => typeof route.params.handle === 'string'
})

const { shopify: { shopName } } = useAppConfig()
const localePath = useLocalePath()
const route = useRoute()

const handle = computed(() => route.params.handle as string)

const { data: policies, error } = await usePolicies()

const policy = computed(() => policies.value?.find(p => p.handle === handle.value))

const links = computed(() => [
  { label: $t('policies.title'), type: 'label' as const },
  ...policies.value?.map(item => ({
    label: item.title,
    to: localePath(`/policies/${item.handle}`)
  })) ?? []
])

if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message,
    fatal: true
  })
}

if (!policy.value) {
  throw createError({
    status: 404,
    statusText: `${$t('error.notFound')}: ${route.fullPath}`,
    message: $t('error.policy'),
    fatal: true
  })
}

useSeoMeta({
  title: `${policy.value?.title} | ${shopName}`,
  description: $t('policies.description')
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

      <ShopifyHtml
        v-if="policy?.body"
        :value="policy.body"
        class="mx-auto w-full max-w-170 lg:mx-0"
      />
    </div>
  </UContainer>
</template>
