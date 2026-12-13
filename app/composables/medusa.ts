/**
 * The Medusa client, see `app/plugins/medusa.ts`. Its requests carry the market's store locale and the customer's
 * token; cart requests take the market's region and country from `useMarket()`. Routes the SDK has no method for go
 * through `useMedusa().client.fetch<T>()`
 */
export const useMedusa = () => useNuxtApp().$medusa

/**
 * The client of the catalog reads: products, prices, collections, categories and the search route. It never sends the
 * customer's token, so prices depend on the market only, see `CatalogClient`
 */
export const useCatalogClient = () => useNuxtApp().$catalog
