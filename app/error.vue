<script setup lang="ts">
import type { NuxtError } from '#app'

import { useLocale } from '@nuxt/ui/composables/useLocale'

const props = defineProps<{
  error: NuxtError
}>()

const { store: { shopName } } = useAppConfig()
const { t, localeProperties } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

const { dir } = useLocale()

// A checkout URL's error page has checkout's layout and no agent tool, also for a URL no page matches, whose route has
// no `meta`, see `isCheckoutPath`
const onCheckout = computed(() => !!route.meta.checkout || isCheckoutPath(route.path))

const status = computed(() => props.error.status ?? 500)

// The status text of other errors is the HTTP one, in English
const title = computed(() => status.value === 404 ? t('error.notFound') : t('error.unknown'))

// Pages throw a specific message like "Product not found", while unmatched routes repeat their status text
const message = computed(() => {
  const { message, statusText } = props.error

  if (!message || message === statusText || message === title.value) return

  return message
})

// The home page's product row. Errors never block on this, a failing request only hides the section. A server error
// shows none: it most likely comes from a backend that failed or didn't answer, which the row would wait for again
const { data: featured } = status.value < 500 ? useFeaturedProducts() : { data: ref<FeaturedProducts>() }

useHead({
  htmlAttrs: {
    lang: () => localeProperties.value.language,
    dir: () => dir.value
  },
  title: () => `${title.value} | ${shopName}`
})
</script>

<template>
  <UApp>
    <NuxtLayout :name="onCheckout ? 'checkout' : undefined">
      <UError
        as="section"
        :error="{ status, statusText: title, message }"
        :redirect="localePath('/')"
        :clear="{ size: 'xl', label: $t('error.home'), class: 'min-w-60' }"
      />

      <UContainer
        v-if="featured?.products.length"
        as="section"
        aria-labelledby="error-products"
        class="pb-28"
      >
        <div class="mb-8 flex items-end justify-between gap-6 border-t border-default pt-12">
          <h2
            id="error-products"
            class="text-[32px]/[1.25] font-medium tracking-[-0.01em] text-highlighted"
          >
            {{ featured.featured ? $t('home.products.featured.title') : $t('home.products.newest.title') }}
          </h2>

          <NuxtLink
            :to="localePath('/collections/all')"
            class="rounded-md text-sm font-medium whitespace-nowrap underline underline-offset-4"
          >
            {{ $t('error.viewAll') }}
          </NuxtLink>
        </div>

        <div class="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <ProductCard
            v-for="product in featured.products"
            :key="product.id"
            :product="product"
            inline
          />
        </div>
      </UContainer>
    </NuxtLayout>

    <!-- A checkout page's error page offers no agent tool either, see `app/layouts/checkout.vue` -->
    <template v-if="!onCheckout">
      <AppNavigateTool />
      <AppStoreTools />
    </template>
  </UApp>
</template>
