<script setup lang="ts">
definePageMeta({
  validate: route => typeof route.params.blogHandle === 'string'
})

const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()

const handle = computed(() => route.params.blogHandle as string)

const perPage = 10

const { params: localization } = useLocalization()
const storefront = useStorefront()
const search = useRouteSearch()

const key = localizedKey('blog', handle)

// The URL search is part of the key, like it is of the payload a navigation loads, so a payload that fails to load
// can't leave the data of the previous URL in place
const { data, error, status } = await useAsyncData(localizedKey('blog', handle, search), async () => {
  const dataSearch = search.value
  const params = new URLSearchParams(dataSearch)
  const before = params.get('before')

  const { data } = await storefront.request(`#graphql
    query FetchBlog(
      $handle: String!,
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      blog(handle: $handle) {
        id
        title
        seo {
          title
          description
        }
        articles(
          first: $first,
          last: $last,
          after: $after,
          before: $before,
          sortKey: PUBLISHED_AT,
          reverse: true
        ) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          nodes {
            id
            title
            handle
            excerpt
            publishedAt
            authorV2 {
              name
            }
          }
        }
      }
    }
  `, {
    variables: {
      handle: handle.value,
      ...(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined }),
      ...localization.value
    },
    cache: 'long'
  })

  return {
    dataSearch,
    blog: data?.blog
  }
})

if (error.value) throw toQueryError(error.value)

// Pagination refetches on the client after setup, so its errors need to reach the error page too
watch(error, (value) => {
  if (value) showError(toQueryError(value))
})

const blog = computed(() => data.value?.blog)

if (!blog.value) {
  throw createError({
    status: 404,
    statusText: `${t('error.notFound')}: ${route.fullPath}`,
    message: t('error.blog'),
    fatal: true
  })
}

const { nodes: articles, pageInfo, loading: loadingPage } = useLoadMore({
  scope: key,
  search: () => data.value?.dataSearch,
  nodes: () => blog.value?.articles.nodes ?? [],
  pageInfo: () => blog.value?.articles.pageInfo
})

const list = useTemplateRef('list')

useScrollAnchor(list, () => articles.value.map(article => article.id), () => loadingPage.value === 'previous')

// The total is only known when every article fits on one page
const count = computed(() => pageInfo.value && !pageInfo.value.hasNextPage && !pageInfo.value.hasPreviousPage
  ? t('blogs.articles', articles.value.length)
  : undefined)

const pagePath = (cursor: 'after' | 'before', value?: string | null) => ({
  path: route.path,
  query: value ? { [cursor]: value } : {}
})

usePageSeo({
  title: () => blog.value?.seo?.title || blog.value?.title,
  description: () => blog.value?.seo?.description || t('seo.description')
})
</script>

<template>
  <UContainer class="pb-30">
    <ContentHeader
      :title="blog?.title"
      :description="count ?? blog?.seo?.description ?? undefined"
      :breadcrumb="[
        { label: $t('breadcrumb.blogs'), to: localePath('/blogs') },
        { label: blog?.title }
      ]"
    />

    <div class="mx-auto max-w-170">
      <div
        v-if="pageInfo?.hasPreviousPage"
        class="mb-10 flex justify-center"
      >
        <UButton
          :to="pagePath('before', pageInfo.startCursor)"
          replace
          :loading="loadingPage === 'previous'"
          color="neutral"
          variant="soft"
          size="xl"
          icon="i-lucide-arrow-up"
          :label="$t('pagination.previous')"
          class="min-w-60"
        />
      </div>

      <div
        v-if="articles.length"
        ref="list"
        class="border-b border-default transition-opacity"
        :class="{ 'opacity-50': status === 'pending' && !loadingPage }"
        :aria-busy="status === 'pending'"
      >
        <article
          v-for="article in articles"
          :key="article.id"
          class="border-t border-default py-10"
        >
          <ContentArticleMeta
            :date="article.publishedAt"
            :author="article.authorV2?.name"
          />

          <h2 class="mt-2.5 text-[28px]/[1.25] font-medium text-highlighted text-balance">
            <NuxtLink
              :to="localePath(`/blogs/${handle}/${article.handle}`)"
              class="transition-colors hover:text-toned link-hover"
            >
              {{ article.title }}
            </NuxtLink>
          </h2>

          <p
            v-if="article.excerpt"
            class="mt-3 text-[17px]/[1.7] text-toned text-pretty"
          >
            {{ article.excerpt }}
          </p>

          <UButton
            :to="localePath(`/blogs/${handle}/${article.handle}`)"
            :label="$t('blogs.read')"
            :aria-label="$t('blogs.readLabel', { title: article.title })"
            color="neutral"
            variant="soft"
            size="lg"
            trailing-icon="i-lucide-arrow-right"
            class="mt-5 px-4"
          />
        </article>
      </div>

      <UEmpty
        v-else
        :description="$t('blogs.noArticles')"
      />

      <div
        v-if="pageInfo?.hasNextPage"
        class="mt-12 flex justify-center"
      >
        <UButton
          :to="pagePath('after', pageInfo.endCursor)"
          replace
          :loading="loadingPage === 'next'"
          color="neutral"
          variant="soft"
          size="xl"
          icon="i-lucide-arrow-down"
          :label="$t('pagination.next')"
          class="min-w-60"
        />
      </div>
    </div>
  </UContainer>
</template>
