// The Medusa client of the app, `useMedusa()`, on the server render and in the browser. The server makes a new app for
// each request, so each request gets its own client. Every request sends the locale of the page's market, and the
// customer's token from the token cookie, which the server render and the browser both read. Catalog reads go through
// a second client, `useCatalogClient()`, which never sends the token
export default defineNuxtPlugin({
  name: 'medusa',
  setup(nuxtApp) {
    const config = useRuntimeConfig()
    const { store } = useAppConfig()
    const session = useCustomerSessionState()

    // On the server, the request's storage, which the server routes share, see `server/utils/customer-token.ts`
    const cookie: CustomerTokenStorage | undefined = import.meta.server ? nuxtApp.ssrContext?.event.context.customerToken : createBrowserCustomerTokenStorage()

    // Signing in, registering, signing out or a 401 sets or removes the token through the SDK, the session follows it
    const storage: CustomerTokenStorage | undefined = cookie && {
      getItem: key => cookie.getItem(key),
      setItem: (key, token) => {
        cookie.setItem(key, token)
        session.value.signedIn = isCustomerToken(token)
      },
      removeItem: (key) => {
        cookie.removeItem(key)
        session.value.signedIn = false
      }
    }

    const options: Omit<MedusaClientOptions, 'storage'> = {
      // The server may reach the backend on an internal URL. The browser only has the public config
      baseUrl: (import.meta.server && config.medusa.backendUrl) || config.public.medusa.backendUrl,
      publishableKey: config.public.medusa.publishableKey,
      locale: () => resolveMarket(nuxtApp.$i18n.locale.value, store.locales).storeLocale
    }

    const medusa: MedusaClient = createMedusaClient({ ...options, storage })
    // Products, prices, collections and categories are read without the customer, see `CatalogClient`
    const catalog: CatalogClient = createCatalogClient(options)

    return {
      provide: { medusa, catalog }
    }
  }
})
