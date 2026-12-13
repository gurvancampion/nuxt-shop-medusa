<script setup lang="ts">
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()
const { language } = useLocalization()

const handle = computed(() => route.params.blogHandle as string)

// The blog and every one of its articles, newest first, read on the server, see `server/api/content/`. A blog's
// articles are files of the repository, so they all fit on one page
const { data, error } = await useFetch(() => `/api/content/blogs/${encodeURIComponent(handle.value)}`, {
  key: localizedKey('blog', handle),
  query: { language }
})

if (error.value) throw toContentError(error.value, t('error.blog'))

const blog = computed(() => data.value?.blog)
const articles = computed(() => data.value?.articles ?? [])

usePageSeo({
  title: () => blog.value?.title,
  description: () => blog.value?.description || t('seo.description')
})
</script>

<template>
  <UContainer class="pb-30">
    <ContentHeader
      :title="blog?.title"
      :description="$t('blogs.articles', articles.length)"
      :breadcrumb="[
        { label: $t('breadcrumb.blogs'), to: localePath('/blogs') },
        { label: blog?.title }
      ]"
    />

    <div class="mx-auto max-w-170">
      <div
        v-if="articles.length"
        class="border-b border-default"
      >
        <article
          v-for="article in articles"
          :key="article.handle"
          class="border-t border-default py-10"
        >
          <ContentArticleMeta
            :date="article.date"
            :author="article.author"
          />

          <!-- An article that isn't translated is in the default language -->
          <h2
            :lang="article.language !== language ? article.language : undefined"
            class="mt-2.5 text-[28px]/[1.25] font-medium text-highlighted text-balance"
          >
            <NuxtLink
              :to="localePath(`/blogs/${handle}/${article.handle}`)"
              class="transition-colors hover:text-toned link-hover"
            >
              {{ article.title }}
            </NuxtLink>
          </h2>

          <p
            :lang="article.language !== language ? article.language : undefined"
            class="mt-3 text-[17px]/[1.7] text-toned text-pretty"
          >
            {{ article.description }}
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
    </div>
  </UContainer>
</template>
