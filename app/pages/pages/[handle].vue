<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()
const { language } = useLocalization()

const handle = computed(() => route.params.handle as string)

// The page with its parsed markdown, read on the server, see `server/api/content/`
const { data: page, error } = await useFetch(() => `/api/content/pages/${encodeURIComponent(handle.value)}`, {
  key: localizedKey('page', handle),
  query: { language }
})

if (error.value) throw toContentError(error.value, t('error.page'))

usePageSeo({
  title: () => page.value?.title,
  description: () => page.value?.description || t('seo.description')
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

      <!-- A page that isn't translated is in the default language -->
      <ContentBody
        v-if="page"
        :value="page.body"
        :lang="page.language !== language ? page.language : undefined"
      />
    </article>
  </UContainer>
</template>
