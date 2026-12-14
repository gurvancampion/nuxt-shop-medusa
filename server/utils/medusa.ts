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

const catalogClient = (event: H3Event, locale: () => string | undefined) => {
  const { medusa, public: { medusa: publicMedusa } } = useRuntimeConfig(event)

  return createCatalogClient({
    baseUrl: medusa.backendUrl || publicMedusa.backendUrl,
    publishableKey: publicMedusa.publishableKey,
    locale
  })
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
