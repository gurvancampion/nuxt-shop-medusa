// Whether the visitor is signed in, from the token cookie. The server render reads it on the pages it renders for each
// visitor, like the account, the cart or the search. A cached page is rendered without the visitor's cookies, so its
// session is always signed out: marking it as not read yet makes the browser read the real one once the page has
// hydrated, instead of trusting the cached one, so the page hydrates exactly as the server rendered it
export default defineNuxtPlugin({
  name: 'customer-session',
  dependsOn: ['medusa'],
  async setup(nuxtApp) {
    const session = useCustomerSessionState()

    const read = async () => isCustomerToken(await nuxtApp.$medusa.client.getToken())

    if (import.meta.server) {
      const cached = !!nuxtApp.ssrContext?.event.context.cached

      session.value = { ready: !cached, signedIn: !cached && await read() }

      return
    }

    // Another tab may have signed in or out meanwhile: they share the cookie. The cart follows, see `app/plugins/cart.ts`
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || !session.value.ready) return

      const signedIn = await read()

      if (signedIn !== session.value.signedIn) session.value = { ready: true, signedIn }
    })

    if (session.value.ready) return

    nuxtApp.hooks.hookOnce('app:suspense:resolve', async () => {
      session.value = { ready: true, signedIn: await read() }
    })
  }
})
