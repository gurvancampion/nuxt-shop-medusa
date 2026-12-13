import type { NuxtError } from '#app'
import type { MaybeRefOrGetter } from 'vue'

export const localizedKey = (...parts: Array<MaybeRefOrGetter<string | undefined>>) => {
  const { locale } = useI18n()

  return computed(() => [locale.value, ...parts.map(part => toValue(part)).filter(Boolean)].join('-'))
}

// The error page for a request that failed, with its status
export const toFatalError = (error: NuxtError, fallbackMessage?: string) => createError({
  status: error.status,
  statusText: error.statusText,
  message: error.message || fallbackMessage,
  fatal: true
})

// The 404 of the current URL, its status text names the URL like Nuxt's own
export const notFound = (message: string) => createError({
  status: 404,
  statusText: `${useNuxtApp().$i18n.t('error.notFound')}: ${useRoute().fullPath}`,
  message,
  fatal: true
})
