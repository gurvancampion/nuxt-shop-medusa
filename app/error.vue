<script setup lang="ts">
import type { NuxtError } from '#app'

import * as locales from '@nuxt/ui/locale'

import { CartProvider } from '~/utils/cart'

const props = defineProps<{
  error: NuxtError
}>()

const { shopify: { shopName } } = useAppConfig()
const { t, localeProperties } = useI18n()
const { language, params: localization } = useLocalization()
const localePath = useLocalePath()

const uiLocale = computed(() => Object.values(locales).find(locale => locale.code === language.value) ?? locales.en)

const status = computed(() => props.error.status ?? 500)

const title = computed(() => status.value === 404
  ? t('error.notFound')
  : props.error.statusText || t('error.unknown'))

// Pages throw a specific message like "Product not found", while unmatched routes repeat their status text
const message = computed(() => {
  const { message, statusText } = props.error

  if (!message || message === statusText || message === title.value) return

  return message
})

// Errors never block on this, a failing request only hides the section
const { data: bestsellers } = useStorefrontData(localizedKey('error', 'bestsellers'), `#graphql
  query FetchErrorBestsellers($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    products(first: 4, sortKey: BEST_SELLING) {
      ...ProductConnectionFields
    }
  }
`, {
  variables: localization,
  transform: data => flattenConnection(data?.products),
  cache: 'long'
})

useHead({
  htmlAttrs: {
    lang: () => localeProperties.value.language,
    dir: () => uiLocale.value.dir
  },
  title: () => `${title.value} | ${shopName}`
})
</script>

<template>
  <UApp :locale="uiLocale">
    <CartProvider>
      <NuxtLayout>
        <section class="flex flex-col items-center px-6 pt-28 pb-30 text-center">
          <h1 class="font-medium">
            <span class="block text-7xl sm:text-8xl leading-none tracking-[-0.02em] text-highlighted">
              {{ status }}
            </span>

            <span class="mt-3.5 block text-xl/[1.4] text-toned">
              {{ title }}
            </span>
          </h1>

          <p
            v-if="message"
            class="mt-3 max-w-130 text-[15px]/[1.6] text-muted text-pretty"
          >
            {{ message }}
          </p>

          <UButton
            size="xl"
            :label="$t('error.home')"
            class="mt-9 min-w-60"
            @click="clearError({ redirect: localePath('/') })"
          />
        </section>

        <UContainer
          v-if="bestsellers?.length"
          as="section"
          aria-labelledby="error-bestsellers"
          class="pb-28"
        >
          <div class="mb-8 flex items-end justify-between gap-6 border-t border-default pt-12">
            <h2
              id="error-bestsellers"
              class="text-[32px]/[1.25] font-medium tracking-[-0.01em] text-highlighted"
            >
              {{ $t('home.products.bestsellers') }}
            </h2>

            <NuxtLink
              :to="localePath('/collections/all')"
              class="text-sm font-medium whitespace-nowrap underline underline-offset-4"
            >
              {{ $t('error.viewAll') }}
            </NuxtLink>
          </div>

          <div class="grid grid-cols-2 gap-6 lg:grid-cols-4">
            <ProductCard
              v-for="product in bestsellers"
              :key="product.id"
              :product="product"
              :quick-add="false"
              inline
            />
          </div>
        </UContainer>
      </NuxtLayout>
    </CartProvider>
  </UApp>
</template>
