import type { Cart } from '#shared/cart'

import { CART_COOKIE, cartCookieOptions, cartFailure, isCartId } from '#shared/cart'

// How long the server render waits for the cart, in seconds. Past that the page renders without it and the browser reads
// it once hydrated, so a slow backend doesn't hold up the account or the search
const SERVER_TIMEOUT = 3

// The visitor's cart, `useCart()`. The server render reads it on the pages it renders for each visitor, like the cart,
// the account or the search, so their header shows the count from the start. A cached page is rendered without the
// visitor's cookies and is the same for everyone: it leaves the cart "not read yet", like the customer session, and the
// browser reads it once the page has hydrated. The header's count then appears without a hydration mismatch
export default defineNuxtPlugin({
  name: 'cart',
  dependsOn: ['medusa', 'i18n:plugin'],
  async setup(nuxtApp) {
    const cart = createCartStore(nuxtApp)
    const state = useCartState()
    const { store } = useAppConfig()

    if (import.meta.server) {
      const event = nuxtApp.ssrContext?.event

      if (!event || event.context.cached) return { provide: { cart } }

      // The server only ever removes the cookie: carts are created and changed in the browser. `useCookie` reads a
      // cookie whose `maxAge` is 0 as already gone, so the attributes go without it, and `null` removes the cookie
      const secure = useRequestURL({ xForwardedProto: true }).protocol === 'https:'
      const { maxAge: _, ...attributes } = cartCookieOptions(null, secure)
      const cookie = useCookie<string | null>(CART_COOKIE, {
        ...attributes,
        // A value that isn't valid percent-encoding is no cart, rather than an error page
        decode: (value: string) => {
          try {
            return decodeURIComponent(value)
          } catch {
            return null
          }
        }
      })
      const cartId = cookie.value

      if (!hasBackend(nuxtApp) || !isCartId(cartId)) {
        // A value that isn't a cart id is removed. Without a backend the cookie stays, for when it comes back
        if (cartId && !isCartId(cartId)) cookie.value = null
        state.value = { ready: true, cart: null }

        return { provide: { cart } }
      }

      try {
        const found = await withTimeout(signal => nuxtApp.$medusa.client.fetch<{ cart: Cart }>(`/store/carts/${cartId}`, {
          query: { fields: cart.fields() },
          signal
        }), SERVER_TIMEOUT).then(({ cart }) => cart, (error) => {
          if (cartFailure(error) === 'missing') return null

          throw error
        })

        // The signed-in customer, from the token: a cart whose customer is someone else isn't rendered for them, see
        // `CartState.held`. The browser settles whose it is
        const token = await nuxtApp.$medusa.client.getToken()
        const customer = isCustomerToken(token) ? readCustomerToken(token)?.customerId : undefined

        if (found && !found.completed_at && customer && found.customer?.id && found.customer.id !== customer) {
          state.value = { ready: true, cart: null, held: found.id }
        } else if (!found || found.completed_at) {
          // A cart that no longer exists or is already completed: the next add creates another one. Checkout opens the
          // order a completed cart became, see `CartState`
          cookie.value = null
          state.value = found ? { ready: true, cart: null, completed: found.id } : { ready: true, cart: null }
        } else if (!cart.misplaced(found)) {
          state.value = { ready: true, cart: found, checkout: !!nuxtApp.$router.currentRoute.value.meta.checkout }
        }

        // A cart in another market, like right after the visitor switched, would show the other currency: the browser
        // moves it to this market before showing it, see `createCartStore`
      } catch {
        // The browser tries again
      }

      return { provide: { cart } }
    }

    if (!state.value.ready) nuxtApp.hooks.hookOnce('app:suspense:resolve', () => {
      cart.load()
    })

    // A link that switches markets without reloading the page takes the cart along
    watch(nuxtApp.$i18n.locale, () => {
      if (state.value.ready) cart.move(resolveMarket(nuxtApp.$i18n.locale.value, store.locales))
    })

    // A signed-in visitor's cart becomes theirs: right after signing in or registering, and on a page, or a change of
    // the cart, that finds a cart that isn't theirs yet, like one filled before signing in in another tab, or one whose
    // transfer got no answer. Only once the page has hydrated, since the cart Medusa answers with may have other totals
    // than the server rendered. A cart already theirs sends nothing. See `useCart().claim`
    const session = useCustomerSessionState()
    let hydrated = false
    const claimable = () => hydrated && session.value.ready && session.value.signedIn && !!(state.value.cart || state.value.held)

    nuxtApp.hooks.hookOnce('app:suspense:resolve', () => {
      hydrated = true

      watch(() => [session.value.ready && session.value.signedIn, state.value.cart, state.value.held] as const, () => {
        if (claimable()) cart.claim()
      }, { immediate: true })
    })

    // Checkout reads more of the cart than the other pages: entering it reads the cart again when needed. It tries the
    // transfer once more too, so its first step says where the order goes
    nuxtApp.$router.beforeResolve(async (to) => {
      await cart.enter(to)

      if (to.meta.checkout && claimable()) await cart.claim({ again: true })
    })

    nuxtApp.$router.afterEach(() => {
      if (claimable()) cart.claim()
    })

    // Another tab may have changed the cart, or finished checkout, meanwhile
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.value.ready) cart.refresh()
    })

    return { provide: { cart } }
  }
})
