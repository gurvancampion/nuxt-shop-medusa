<script setup lang="ts">
import type { NuxtError } from '#app'

import { useLocale } from '@nuxt/ui/composables/useLocale'

const props = defineProps<{
  error: NuxtError
}>()

const { store: { shopName } } = useAppConfig()
const { t, localeProperties } = useI18n()
const localePath = useLocalePath()

const { dir } = useLocale()

const status = computed(() => props.error.status ?? 500)

// The status text of other errors is the HTTP one, in English
const title = computed(() => status.value === 404 ? t('error.notFound') : t('error.unknown'))

// Pages throw a specific message like "Product not found", while unmatched routes repeat their status text
const message = computed(() => {
  const { message, statusText } = props.error

  if (!message || message === statusText || message === title.value) return

  return message
})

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
    <NuxtLayout>
      <UError
        as="section"
        :error="{ status, statusText: title, message }"
        :redirect="localePath('/')"
        :clear="{ size: 'xl', label: $t('error.home'), class: 'min-w-60' }"
      />
    </NuxtLayout>
  </UApp>
</template>
