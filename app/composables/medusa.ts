/**
 * The Medusa client, see `app/plugins/medusa.ts`. Its requests carry the market's store locale; product and cart
 * requests take the market's region and country from `useMarket()`. Routes the SDK has no method for go through
 * `useMedusa().client.fetch<T>()`
 */
export const useMedusa = () => useNuxtApp().$medusa
