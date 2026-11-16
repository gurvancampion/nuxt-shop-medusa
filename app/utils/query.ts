import type { NuxtError } from '#app'
import type { MaybeRefOrGetter } from 'vue'

export const localizedKey = (...parts: Array<MaybeRefOrGetter<string | undefined>>) => {
  const { locale } = useI18n()

  return computed(() => [locale.value, ...parts.map(part => toValue(part)).filter(Boolean)].join('-'))
}

export const toQueryError = (error: NuxtError) => {
  const graphQLErrors = (error.cause as { graphQLErrors?: { extensions?: { code?: string } }[] } | undefined)?.graphQLErrors
  const rejected = !!graphQLErrors?.length && graphQLErrors.every(({ extensions }) => !extensions?.code)

  return createError({
    status: rejected ? 400 : error.status,
    statusText: rejected ? undefined : error.statusText,
    message: error.message,
    fatal: true
  })
}
