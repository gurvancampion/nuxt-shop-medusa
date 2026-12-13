// The Medusa client of the app, `useMedusa()`, on the server render and in the browser. The server makes a new app for
// each request, so each request gets its own client. Every request sends the locale of the page's market
export default defineNuxtPlugin({
  name: 'medusa',
  setup(nuxtApp) {
    const config = useRuntimeConfig()
    const { store } = useAppConfig()

    const client = createMedusaClient({
      // The server may reach the backend on an internal URL. The browser only has the public config
      baseUrl: (import.meta.server && config.medusa.backendUrl) || config.public.medusa.backendUrl,
      publishableKey: config.public.medusa.publishableKey,
      locale: () => resolveMarket(nuxtApp.$i18n.locale.value, store.locales).storeLocale
    })

    return {
      provide: {
        medusa: client
      }
    }
  }
})
