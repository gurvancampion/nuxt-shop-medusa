<script setup lang="ts">
definePageMeta({
  validate: route =>
    typeof route.params.blogHandle === 'string'
    && typeof route.params.articleHandle === 'string'
})

const { shopify: { shopName } } = useAppConfig()
const localePath = useLocalePath()
const route = useRoute()

const handle = computed(() => route.params.blogHandle as string)
const article = computed(() => route.params.articleHandle as string)

const { params: localization } = useLocalization()

const { data: blog, error } = await useStorefrontData(localizedKey('article', handle, article), `#graphql
  query FetchBlogArticle($handle: String!, $article: String!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    blog(handle: $handle) {
      title
      articleByHandle(handle: $article) {
        ...ArticleFields
      }
    }
  }
`, {
  variables: computed(() => ({
    handle: handle.value,
    article: article.value,
    ...localization.value
  })),
  transform: data => data?.blog,
  cache: 'long'
})

const articleData = computed(() => blog.value?.articleByHandle)

if (error.value) {
  throw createError({
    status: error.value.status,
    statusText: error.value.statusText,
    message: error.value.message,
    fatal: true
  })
}

if (!articleData.value) {
  throw createError({
    status: 404,
    statusText: `${$t('error.notFound')}: ${route.fullPath}`,
    message: $t('error.article'),
    fatal: true
  })
}

useSeoMeta({
  title: `${articleData.value?.seo?.title ?? articleData.value?.title} | ${shopName}`,
  description: articleData.value?.seo?.description ?? $t('seo.description')
})
</script>

<template>
  <UContainer class="py-6 lg:py-8">
    <UBreadcrumb
      :items="[
        { label: $t('breadcrumb.blogs'), to: localePath('/blogs') },
        { label: blog?.title, to: localePath(`/blogs/${handle}`) },
        { label: articleData?.title, to: localePath(`/blogs/${handle}/${article}`) }
      ]"
      class="mb-8"
    />

    <h1 class="text-4xl lg:text-5xl text-gray-900 font-extrabold mb-6 lg:mb-8">
      {{ articleData?.title }}
    </h1>

    <ShopifyHtml
      v-if="articleData?.contentHtml"
      :value="articleData.contentHtml"
    />
  </UContainer>
</template>
