// A cached page is rendered without the visitor's cookies, so its session is always signed out. Marking it as not
// read yet makes the browser read the real one once the page is mounted, instead of trusting the cached one
export default defineNuxtPlugin({
  name: 'customer-session',
  dependsOn: ['shopify:customer-account:session'],
  setup() {
    if (!useRequestEvent()?.context.cached) return

    const { isEnabled, isReady } = useCustomerAccountSession()

    if (isEnabled.value) isReady.value = false
  }
})
