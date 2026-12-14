import type { H3Event } from 'h3'
import type { Market } from '#shared/types/market'

/**
 * The Medusa client of a server request, for server routes, which can't reach the app's plugin. Each request gets its
 * own, so one visitor's session can never serve another. It sends the request's market locale, see
 * `server/plugins/market.ts`, and the customer's token from the token cookie, see `server/utils/customer-token.ts`. Its
 * name differs from the app's `useMedusa()` because the app's types also check the server routes, for `$fetch`, with
 * the app's auto-imports
 */
export const useServerMedusa = (event: H3Event) => {
  if (!event.context.medusa) {
    const { medusa, public: { medusa: publicMedusa } } = useRuntimeConfig(event)

    event.context.medusa = createMedusaClient({
      baseUrl: medusa.backendUrl || publicMedusa.backendUrl,
      publishableKey: publicMedusa.publishableKey,
      locale: () => event.context.market?.storeLocale,
      storage: useCustomerTokenStorage(event)
    })
  }

  return event.context.medusa
}

/** How many catalog requests a server request sends at once, across all its catalog clients */
const CATALOG_CONCURRENCY = 6

/**
 * Runs tasks `concurrency` at a time, the others wait in turn. A finished task hands its place to the next one, so no
 * new task can take it in between
 */
const createQueue = (concurrency: number) => {
  let active = 0
  const waiting: Array<() => void> = []

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active < concurrency) active++
    else await new Promise<void>(resolve => waiting.push(resolve))

    try {
      return await task()
    } finally {
      const next = waiting.shift()

      if (next) next()
      else active--
    }
  }
}

const catalogClient = (event: H3Event, locale: () => string | undefined) => {
  const { medusa, public: { medusa: publicMedusa } } = useRuntimeConfig(event)

  const client = createCatalogClient({
    baseUrl: medusa.backendUrl || publicMedusa.backendUrl,
    publishableKey: publicMedusa.publishableKey,
    locale
  })

  // A request that reads a lot, like `llms-full.txt` rendering every page, waits for its turn rather than sending all
  // its requests to the backend at once. The SDK's methods all go through `fetch`
  const queue = event.context.catalogQueue ??= createQueue(CATALOG_CONCURRENCY)
  const fetch = client.client.fetch.bind(client.client)

  client.client.fetch = ((input, init) => queue(() => fetch(input, init))) as typeof fetch

  return client
}

/**
 * The catalog client of a server request: products, prices, collections, categories and the search route, without the
 * customer's token, so prices depend on the market only, see `CatalogClient`. It sends the request's market locale, or
 * `market`'s, for a route that reads another market than its own, like a markdown page for agents read from
 * `llms-full.txt` or the assistant
 */
export const useServerCatalogClient = (event: H3Event, market?: Market) => {
  if (market && market.storeLocale !== event.context.market?.storeLocale) return catalogClient(event, () => market.storeLocale)

  event.context.catalog ??= catalogClient(event, () => event.context.market?.storeLocale)

  return event.context.catalog
}
