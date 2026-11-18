<script setup lang="ts">
const { shopify: { shopName } } = useAppConfig()
const localePath = useLocalePath()
const { t } = useI18n()

const { params: localization } = useLocalization()

// Counting every article would exceed the query cost limit, so the count stops at one page and shows "24+" past it
const articlesLimit = 24

const { data: blogs, error } = await useStorefrontData(localizedKey('blogs'), `#graphql
  query FetchBlogs($first: Int, $articles: Int, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    blogs(first: $first) {
      nodes {
        id
        handle
        title
        articles(first: $articles) {
          pageInfo {
            hasNextPage
          }
          nodes {
            id
          }
        }
      }
    }
  }
`, {
  variables: computed(() => ({
    ...connectionParamsSchema.extend(localizationParamsSchema.shape).parse({
      first: 50,
      ...localization.value
    }),
    articles: articlesLimit
  })),
  transform: data => data?.blogs.nodes,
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

type Blog = NonNullable<typeof blogs.value>[number]

const articleCount = (blog: Blog) => blog.articles.pageInfo.hasNextPage
  ? t('blogs.articlesMore', { count: blog.articles.nodes.length })
  : t('blogs.articles', blog.articles.nodes.length)

useSeoMeta({
  title: `${t('blogs.title')} | ${shopName}`,
  description: t('blogs.description')
})
</script>

<template>
  <UContainer class="pb-30">
    <ContentHeader
      :title="$t('blogs.title')"
      :description="$t('blogs.description')"
    />

    <ul
      v-if="blogs?.length"
      class="mx-auto grid max-w-170 gap-3"
    >
      <li
        v-for="blog in blogs"
        :key="blog.id"
      >
        <UPageCard
          :to="localePath(`/blogs/${blog.handle}`)"
          :title="blog.title"
          :description="articleCount(blog)"
          variant="soft"
          class="group"
          :ui="{
            container: 'flex-row lg:flex items-center justify-between gap-6 px-8 py-7 sm:px-8 sm:py-7',
            wrapper: 'min-w-0',
            title: 'text-2xl/[1.3]',
            description: 'text-[15px]'
          }"
        >
          <template #title>
            <h2>{{ blog.title }}</h2>
          </template>

          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-default">
            <UIcon
              name="i-lucide-arrow-right"
              class="size-4 transition-transform duration-250 group-hover:translate-x-0.5"
            />
          </span>
        </UPageCard>
      </li>
    </ul>

    <UEmpty
      v-else
      :description="$t('blogs.empty')"
    />
  </UContainer>
</template>
