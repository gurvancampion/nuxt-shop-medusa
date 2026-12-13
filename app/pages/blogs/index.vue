<script setup lang="ts">
const localePath = useLocalePath()
const { t } = useI18n()
const { language } = useLocalization()
const contentLang = useContentLang()

// The blogs of `content/<language>/blogs/`, read on the server, see `server/api/content/`
const { data: blogs, error } = await useFetch('/api/content/blogs', {
  key: localizedKey('blogs'),
  query: { language }
})

if (error.value) throw toFatalError(error.value)

usePageSeo({
  title: () => t('blogs.title'),
  description: () => t('blogs.description')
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
        :key="blog.handle"
      >
        <UPageCard
          :to="localePath(`/blogs/${blog.handle}`)"
          :title="blog.title"
          :description="$t('blogs.articles', blog.articles)"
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
            <h2 :lang="contentLang(blog)">
              {{ blog.title }}
            </h2>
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
