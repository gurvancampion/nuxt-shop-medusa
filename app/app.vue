<script setup lang="ts">
import type { CartDataFromHandlers, CartGetData, CartServerHandlers } from '@shopify/hydrogen'

import * as locales from '@nuxt/ui/locale'

import { CartProvider } from '~/utils/cart'

const { shopify: { shopName } } = useAppConfig()
const { localeProperties } = useI18n()
const { language } = useLocalization()
const route = useRoute()

// Fetched on the server once a cart exists, so the header renders its count, while pages for visitors without
// one stay cacheable. The module marks a response that reads the cart as personalized
const cartId = useCookie('cart')

const { data: cart } = await useFetch<CartGetData<CartDataFromHandlers<CartServerHandlers>>>('/api/cart', {
  key: 'cart',
  immediate: !!route.meta.cart || !!cartId.value
})

if (import.meta.server && route.meta.cart) useResponseHeader('cache-control').value = 'private, no-store'

const uiLocale = computed(() => Object.values(locales).find(locale => locale.code === language.value) ?? locales.en)

const localeHead = useLocaleHead({ lang: false, dir: false })

useHead({
  htmlAttrs: {
    lang: () => localeProperties.value.language,
    dir: () => uiLocale.value.dir
  },

  title: shopName,

  link: () => localeHead.value.link,

  meta: () => localeHead.value.meta
})

// The same preview as the other templates, hosted with theirs on ui.nuxt.com
useSeoMeta({
  ogImage: 'https://ui.nuxt.com/assets/templates/nuxt/shop-light.png',
  twitterCard: 'summary_large_image'
})
</script>

<template>
  <UApp :locale="uiLocale">
    <CartProvider :initial-data="cart ?? undefined">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </CartProvider>
  </UApp>
</template>
