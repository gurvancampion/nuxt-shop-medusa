<script setup lang="ts">
import { useLocale } from '@nuxt/ui/composables/useLocale'
import { withQuery } from 'ufo'

const { store: { shopName } } = useAppConfig()
const route = useRoute()
const { t, localeProperties } = useI18n()

const { dir } = useLocale()

const localeHead = useLocaleHead({ lang: false, dir: false })

// A collection listing's later pages are pages of their own for search engines: their canonical, `og:url` and
// `hreflang` URLs keep the page the listing rendered, see `useCanonicalPage`. Every other URL drops its query
const canonicalPage = useCanonicalPage()
const withPage = <T extends string | number | undefined>(href: T) => {
  const page = canonicalPage.value?.path === route.path ? canonicalPage.value.page : undefined

  return typeof href === 'string' && href && page ? withQuery(href, { page }) : href
}

// Checkout's pages, also a URL under it that no page matches, see `isCheckoutPath`
const onCheckout = computed(() => !!route.meta.checkout || isCheckoutPath(route.path))

useHead({
  htmlAttrs: {
    lang: () => localeProperties.value.language,
    dir: () => dir.value
  },

  title: shopName,

  // Checkout's pages are `noindex` and their URLs the visitor's own, like the order's id: no canonical, no `hreflang`
  // links and no `og:url`
  link: () => onCheckout.value
    ? []
    : localeHead.value.link?.map(link => link.rel === 'canonical' || link.rel === 'alternate' ? { ...link, href: withPage(link.href) } : link),

  // `og:locale:alternate` lists locales served from the same URL, each market has its own URL and `hreflang` link
  // instead. Skipping it drops 44 tags from every page
  meta: () => onCheckout.value
    ? []
    : localeHead.value.meta
        ?.filter(meta => meta.property !== 'og:locale:alternate')
        .map(meta => meta.property === 'og:url' ? { ...meta, content: withPage(meta.content) } : meta)
})

// The same preview as the other templates, hosted with theirs on ui.nuxt.com. Pages with their own image replace it
useSeoMeta({
  ogType: 'website',
  ogSiteName: shopName,
  ogImage: 'https://ui.nuxt.com/assets/templates/nuxt/shop-light.png',
  twitterCard: 'summary_large_image'
})

const localePath = useLocalePath()
const absolute = useAbsoluteUrl()

// Tells search engines and agents who runs the store and how to search it
useJsonLd('site', () => [{
  '@type': 'Organization',
  '@id': absolute('/#organization'),
  'name': shopName,
  'description': t('seo.description'),
  'url': absolute(localePath('/'))
}, {
  '@type': 'WebSite',
  '@id': absolute('/#website'),
  'name': shopName,
  'url': absolute(localePath('/')),
  'inLanguage': localeProperties.value.language,
  // What the store is built with, which agents pair with its name when they search for it. Each term appears on the
  // homepage, in the hero or the footer
  'keywords': ['Medusa storefront', 'Nuxt UI', 'Nuxt Shop Template', 'Medusa', 'Nuxt'],
  'publisher': { '@id': absolute('/#organization') },
  'potentialAction': {
    '@type': 'SearchAction',
    'target': { '@type': 'EntryPoint', 'urlTemplate': `${absolute(localePath('/search'))}?q={search_term_string}` },
    'query-input': 'required name=search_term_string'
  }
}])
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>

    <!-- Checkout pages offer no agent tool, see `app/layouts/checkout.vue` -->
    <template v-if="!onCheckout">
      <AppNavigateTool />
      <AppStoreTools />
    </template>
  </UApp>
</template>
