<script setup lang="ts">
import type { CartDataFromHandlers, CartGetData, CartServerHandlers } from '@shopify/hydrogen'

import { useLocale } from '@nuxt/ui/composables/useLocale'

import { CartProvider } from '~/utils/cart'

const { shopify: { shopName } } = useAppConfig()
const { t, localeProperties } = useI18n()
const route = useRoute()

// Fetched on the server once a cart exists, so the header renders its count, while pages for visitors without
// one stay cacheable. Never during hydration: a page the CDN cached for someone else has no cart in its payload,
// and `CartProvider` loads the cart itself once mounted when it gets none
const cartId = useCookie('cart')

const { data: cart } = await useFetch<CartGetData<CartDataFromHandlers<CartServerHandlers>>>('/api/cart', {
  key: 'cart',
  immediate: !!route.meta.cart || (import.meta.server && !!cartId.value)
})

if (import.meta.server && route.meta.cart) useResponseHeader('cache-control').value = 'private, no-store'

const { dir } = useLocale()

const localeHead = useLocaleHead({ lang: false, dir: false })

useHead({
  htmlAttrs: {
    lang: () => localeProperties.value.language,
    dir: () => dir.value
  },

  title: shopName,

  link: () => localeHead.value.link,

  meta: () => localeHead.value.meta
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
    <CartProvider :initial-data="cart ?? undefined">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </CartProvider>
  </UApp>
</template>
