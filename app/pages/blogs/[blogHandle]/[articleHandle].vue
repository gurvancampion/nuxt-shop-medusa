<script setup lang="ts">
definePageMeta({
  validate: route =>
    typeof route.params.blogHandle === 'string'
    && typeof route.params.articleHandle === 'string'
})

const { shopify: { shopName } } = useAppConfig()
const localePath = useLocalePath()
const route = useRoute()
const { t, localeProperties } = useI18n()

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
        authorV2 {
          name
        }
        image {
          url
          altText
          width
          height
        }
      }
      articles(first: 3, sortKey: PUBLISHED_AT, reverse: true) {
        nodes {
          id
          title
          handle
          excerpt
          publishedAt
        }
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

// The board shows two recent articles next to each other, never the one being read
const more = computed(() => blog.value?.articles.nodes.filter(item => item.handle !== article.value).slice(0, 2) ?? [])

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
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.article'),
    fatal: true
  })
}

useSeoMeta({
  title: `${articleData.value?.seo?.title ?? articleData.value?.title} | ${shopName}`,
  description: articleData.value?.seo?.description ?? articleData.value?.excerpt ?? t('seo.description'),
  // The cover makes a better preview than the template's own image
  ogImage: articleData.value?.image?.url
})
</script>

<template>
  <UContainer class="pb-30">
    <article class="mx-auto max-w-170">
      <ContentHeader
        as="header"
        :title="articleData?.title"
        :description="articleData?.excerpt ?? undefined"
        :breadcrumb="[
          { label: $t('breadcrumb.blogs'), to: localePath('/blogs') },
          { label: blog?.title, to: localePath(`/blogs/${handle}`), active: false }
        ]"
        :ui="{
          root: 'border-b pb-12',
          headline: 'mb-4',
          description: 'mt-4 max-w-140 text-[19px]/[1.55] text-pretty'
        }"
      >
        <ContentArticleMeta
          v-if="articleData?.publishedAt"
          :date="articleData.publishedAt"
          :author="articleData.authorV2?.name"
          class="mt-5"
        />
      </ContentHeader>

      <NuxtImg
        v-if="articleData?.image"
        :src="articleData.image.url"
        :alt="articleData.image.altText ?? ''"
        :width="articleData.image.width ?? undefined"
        :height="articleData.image.height ?? undefined"
        sizes="100vw sm:680px"
        class="mt-10 aspect-video w-full rounded-lg bg-elevated object-cover"
      />

      <ShopifyHtml
        v-if="articleData?.contentHtml"
        :value="articleData.contentHtml"
        class="pt-10"
      />
    </article>

    <section
      v-if="more.length"
      aria-labelledby="more-articles"
      class="mx-auto mt-24 max-w-170"
    >
      <div class="mb-5 flex items-baseline justify-between gap-4">
        <h2
          id="more-articles"
          class="text-xl font-medium text-highlighted"
        >
          {{ $t('article.more', { blog: blog?.title }) }}
        </h2>

        <NuxtLink
          :to="localePath(`/blogs/${handle}`)"
          class="shrink-0 text-sm font-medium text-muted transition-colors hover:text-toned link-hover"
        >
          {{ $t('article.viewAll') }}
        </NuxtLink>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <UPageCard
          v-for="item in more"
          :key="item.id"
          :to="localePath(`/blogs/${handle}/${item.handle}`)"
          :title="item.title"
          :description="item.excerpt ?? undefined"
          variant="soft"
          class="group"
          :ui="{
            container: 'p-6 sm:p-6',
            header: 'mb-2',
            title: 'text-[17px]/[1.35]',
            description: 'mt-2 line-clamp-3 text-sm/[1.6]',
            footer: 'pt-5'
          }"
        >
          <template #header>
            <NuxtTime
              :datetime="item.publishedAt"
              :locale="localeProperties.language"
              year="numeric"
              month="long"
              day="numeric"
              class="text-[13px] text-muted"
            />
          </template>

          <template #title>
            <h3>{{ item.title }}</h3>
          </template>

          <template #footer>
            <span class="inline-flex items-center gap-1.5 text-sm font-medium text-highlighted">
              {{ $t('blogs.read') }}
              <UIcon
                name="i-lucide-arrow-right"
                class="size-4 transition-transform duration-250 group-hover:translate-x-0.5"
              />
            </span>
          </template>
        </UPageCard>
      </div>
    </section>
  </UContainer>
</template>
