// Moved out of `app/utils/query.ts`, which keeps its generic helpers: this one reads the GraphQL errors of a Storefront
// API request

import type { NuxtError } from '#app'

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
