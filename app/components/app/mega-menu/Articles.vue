<script lang="ts">
// The latest articles of the item's blog in a language, read on the server, see `server/api/content/`
const articlesKey = (language: string, item: MenuItem) => `mega-menu-articles-${language}-${item.handle}`

const fetchArticles = (language: string, item: MenuItem) => $fetch('/api/content/articles', {
  query: { language, blog: item.handle, limit: 3 }
})

// Loads the articles once the page is idle, so the panel opens with them, see `app/utils/mega-menu.ts`
export const prefetch: MegaMenuPrefetch = (item, { market }) =>
  prefetchPanelData(articlesKey(market.language, item), () => fetchArticles(market.language, item))
</script>

<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
  /** Every item of the main menu, which every panel gets */
  menu: MenuItem[]
}>()

const { t, localeProperties } = useI18n()
const localePath = useLocalePath()
const { language } = useLocalization()

// The same key as `prefetch`, whose result it reuses
const { data: articles, status } = useAsyncData(() => articlesKey(language.value, props.item), () => fetchArticles(language.value, props.item), {
  lazy: true,
  getCachedData: keepCachedData
})

const itemLink = useMenuItemLink()

// A tap only opens this panel, so the blog itself is linked from here
const links = computed(() => {
  const link = itemLink(props.item)

  return [
    ...(link ? [link] : []),
    ...props.item.children.map(({ label, to }) => ({ label, to })),
    { label: t('megaMenu.allBlogs'), to: localePath('/blogs') }
  ]
})
</script>

<template>
  <AppMegaMenuLayout
    :label="props.item.label"
    :links="links"
  >
    <ul
      v-if="status === 'pending' && !articles"
      class="grid grid-cols-3 gap-8"
    >
      <li
        v-for="index in 3"
        :key="index"
      >
        <USkeleton class="h-64 rounded-lg" />
      </li>
    </ul>

    <ul
      v-else-if="articles?.length"
      class="grid grid-cols-3 gap-8"
    >
      <li
        v-for="article in articles"
        :key="article.handle"
      >
        <NuxtLink
          :to="localePath(`/blogs/${article.blog}/${article.handle}`)"
          class="group flex h-64 flex-col rounded-lg bg-elevated p-7"
        >
          <NuxtTime
            :datetime="article.date"
            :locale="localeProperties.language"
            year="numeric"
            month="short"
            day="numeric"
            time-zone="UTC"
            class="text-[13px] text-muted"
          />

          <!-- An article that isn't translated is in the default language -->
          <span
            :lang="article.language !== language ? article.language : undefined"
            class="mt-3 line-clamp-2 text-[19px]/[1.3] font-medium"
          >
            {{ article.title }}
          </span>

          <span
            :lang="article.language !== language ? article.language : undefined"
            class="mt-2.5 line-clamp-3 text-sm/[1.6] text-muted"
          >
            {{ article.description }}
          </span>

          <span class="mt-auto pt-5 text-sm text-toned link-underline group-hover:decoration-primary">
            {{ $t('megaMenu.readArticle') }}
          </span>
        </NuxtLink>
      </li>
    </ul>
  </AppMegaMenuLayout>
</template>
