<script setup lang="ts">
const localePath = useLocalePath()
const route = useRoute()
const { t, localeProperties } = useI18n()
const { language } = useLocalization()
const contentLang = useContentLang()
const img = useImage()

const handle = computed(() => route.params.blogHandle as string)
const article = computed(() => route.params.articleHandle as string)

// The article with its parsed markdown, its blog and two more of its articles, read on the server, see
// `server/api/content/`
const { data, error } = await useFetch(() => `/api/content/blogs/${encodeURIComponent(handle.value)}/${encodeURIComponent(article.value)}`, {
  key: localizedKey('article', handle, article),
  query: { language }
})

if (error.value) throw toContentError(error.value, t('error.article'))

const blog = computed(() => data.value?.blog)
const articleData = computed(() => data.value?.article)

// The board shows two recent articles next to each other, never the one being read
const more = computed(() => data.value?.more ?? [])

// An article that isn't translated is in the default language
const articleLanguage = computed(() => contentLang(articleData.value))

const absolute = useAbsoluteUrl()

// The cover, resized like on the page, makes a better preview than the template's own image
const cover = computed(() => articleData.value && absolute(img(articleData.value.image.src, { width: 1200 })))

usePageSeo({
  title: () => articleData.value?.title,
  description: () => articleData.value?.description,
  image: cover,
  type: 'article'
})

useSeoMeta({
  articlePublishedTime: () => articleData.value?.date,
  articleTag: () => articleData.value?.tags
})

// The article for rich results and agents: its headline, cover, author and date, and where it sits in the store
useJsonLd('article', () => {
  if (!articleData.value || !blog.value) return

  const blogUrl = absolute(localePath(`/blogs/${handle.value}`))
  const url = absolute(localePath(`/blogs/${handle.value}/${article.value}`))

  return [{
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    'headline': articleData.value.title,
    'description': articleData.value.description,
    'image': cover.value,
    'datePublished': articleData.value.date,
    'author': { '@type': 'Person', 'name': articleData.value.author },
    'keywords': articleData.value.tags.length ? articleData.value.tags : undefined,
    'inLanguage': articleData.value.language,
    'url': url,
    'mainEntityOfPage': url,
    'isPartOf': { '@type': 'Blog', 'name': blog.value.title, 'url': blogUrl },
    'publisher': { '@id': absolute('/#organization') }
  }, toBreadcrumbList([
    { label: t('breadcrumb.blogs'), to: localePath('/blogs') },
    { label: blog.value.title, to: localePath(`/blogs/${handle.value}`) },
    { label: articleData.value.title }
  ], absolute, url)]
})
</script>

<template>
  <UContainer class="pb-30">
    <article class="mx-auto max-w-170">
      <ContentHeader
        as="header"
        :title="articleData?.title"
        :title-lang="articleLanguage"
        :description="articleData?.description"
        :description-lang="articleLanguage"
        :breadcrumb="[
          { label: $t('breadcrumb.blogs'), to: localePath('/blogs') },
          { label: blog?.title, lang: contentLang(blog), to: localePath(`/blogs/${handle}`), active: false }
        ]"
        :ui="{
          root: 'border-b pb-12',
          headline: 'mb-4',
          description: 'mt-4 max-w-140 text-[19px]/[1.55] text-pretty'
        }"
      >
        <ContentArticleMeta
          v-if="articleData?.date"
          :date="articleData.date"
          :author="articleData.author"
          class="mt-5"
        />
      </ContentHeader>

      <NuxtImg
        v-if="articleData?.image"
        :src="articleData.image.src"
        :alt="articleData.image.alt"
        :lang="articleLanguage"
        :width="articleData.image.width"
        :height="articleData.image.height"
        sizes="100vw sm:680px"
        class="mt-10 aspect-video w-full rounded-lg bg-elevated object-cover"
      />

      <ContentBody
        v-if="articleData"
        :value="articleData.body"
        :lang="articleLanguage"
        class="pt-10"
      />

      <ul
        v-if="articleData?.tags.length"
        :aria-label="$t('article.tags')"
        :lang="articleLanguage"
        class="mt-10 flex flex-wrap gap-2"
      >
        <li
          v-for="tag in articleData.tags"
          :key="tag"
        >
          <UBadge
            :label="tag"
            color="neutral"
            variant="soft"
          />
        </li>
      </ul>
    </article>

    <section
      v-if="more.length"
      aria-labelledby="more-articles"
      class="mx-auto mt-24 max-w-170"
    >
      <div class="mb-5 flex items-baseline justify-between gap-4">
        <i18n-t
          id="more-articles"
          keypath="article.more"
          tag="h2"
          scope="global"
          class="text-xl font-medium text-highlighted"
        >
          <template #blog>
            <span :lang="contentLang(blog)">{{ blog?.title }}</span>
          </template>
        </i18n-t>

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
          :key="item.handle"
          :to="localePath(`/blogs/${handle}/${item.handle}`)"
          :title="item.title"
          :description="item.description"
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
              :datetime="item.date"
              :locale="localeProperties.language"
              year="numeric"
              month="long"
              day="numeric"
              time-zone="UTC"
              class="text-[13px] text-muted"
            />
          </template>

          <template #title>
            <h3 :lang="contentLang(item)">
              {{ item.title }}
            </h3>
          </template>

          <template #description>
            <span :lang="contentLang(item)">{{ item.description }}</span>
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
