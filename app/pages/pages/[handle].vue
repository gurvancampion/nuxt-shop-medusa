<script setup lang="ts">
definePageMeta({
  validate: route => typeof route.params.handle === 'string'
})

const route = useRoute()
const { t } = useI18n()

const handle = computed(() => route.params.handle as string)

const { params: localization } = useLocalization()

const { data: page, error } = await useStorefrontData(localizedKey('page', handle), `#graphql
  query FetchPage($handle: String!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    page(handle: $handle) {
      ...PageFields
    }
  }
`, {
  variables: computed(() => ({
    handle: handle.value,
    ...localization.value
  })),
  transform: data => data?.page,
  cache: 'long'
})

if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message,
    fatal: true
  })
}

if (!page.value) {
  throw createError({
    status: 404,
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.page'),
    fatal: true
  })
}

usePageSeo({
  title: () => page.value?.seo?.title || page.value?.title,
  description: () => page.value?.seo?.description || page.value?.bodySummary || t('seo.description')
})
</script>

<template>
  <UContainer class="pb-30">
    <article class="mx-auto max-w-170">
      <ContentHeader
        as="header"
        :title="page?.title"
        :ui="{ root: 'pb-12' }"
      />

      <ShopifyHtml
        type="page"
        :handle="handle"
      />
    </article>
  </UContainer>
</template>
