<script setup lang="ts">
const props = defineProps<{
  item: MenuItem
}>()

const { t, localeProperties } = useI18n()
const localePath = useLocalePath()
const { params: localization } = useLocalization()

const { data, status } = useStorefrontData(localizedKey('mega-menu', 'blog', () => props.item.handle), `#graphql
  query MegaMenuArticles($handle: String!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    blog(handle: $handle) {
      articles(first: 3, sortKey: PUBLISHED_AT, reverse: true) {
        nodes {
          id
          handle
          title
          excerpt
          publishedAt
        }
      }
    }
  }
`, {
  variables: computed(() => ({
    handle: props.item.handle ?? '',
    ...localization.value
  })),
  transform: data => data?.blog,
  lazy: true,
  getCachedData: keepCachedData,
  cache: 'long'
})

const itemLink = useMenuItemLink()

// A tap only opens this panel, so the blog itself is linked from here
const links = computed(() => {
  const link = itemLink(props.item)

  return [
    ...(link ? [link] : []),
    ...props.item.children,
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
      v-if="status === 'pending' && !data"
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
      v-else-if="data?.articles.nodes.length"
      class="grid grid-cols-3 gap-8"
    >
      <li
        v-for="article in data.articles.nodes"
        :key="article.id"
      >
        <NuxtLink
          :to="localePath(`/blogs/${props.item.handle}/${article.handle}`)"
          class="group flex h-64 flex-col rounded-lg bg-elevated p-7"
        >
          <NuxtTime
            :datetime="article.publishedAt"
            :locale="localeProperties.language"
            year="numeric"
            month="short"
            day="numeric"
            class="text-[13px] text-muted"
          />

          <span class="mt-3 line-clamp-2 text-[19px]/[1.3] font-medium">
            {{ article.title }}
          </span>

          <span
            v-if="article.excerpt"
            class="mt-2.5 line-clamp-3 text-sm/[1.6] text-muted"
          >
            {{ article.excerpt }}
          </span>

          <span class="mt-auto pt-5 text-sm text-toned link-underline group-hover:decoration-primary">
            {{ $t('megaMenu.readArticle') }}
          </span>
        </NuxtLink>
      </li>
    </ul>
  </AppMegaMenuLayout>
</template>
