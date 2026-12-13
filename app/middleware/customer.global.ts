/**
 * Who a page is for, declared with `definePageMeta({ customer })`. A child page inherits its parent's value unless it
 * sets its own: every page under `/account` needs a customer, see `app/pages/account.vue`.
 * - `required`: a signed-in customer. Anyone else goes to sign in, then comes back
 * - `guest`: a visitor who isn't signed in, like the sign-in page. A customer goes to the account instead
 * - `any`: anyone, like the password reset pages
 */
declare module '#app' {
  interface PageMeta {
    customer?: 'required' | 'guest' | 'any'
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const audience = to.meta.customer

  if (audience !== 'required' && audience !== 'guest') return

  const { $medusa } = useNuxtApp()
  const localePath = useLocalePath()

  const token = await $medusa.client.getToken()
  const signedIn = isCustomerToken(token)

  if (audience === 'required' && !signedIn) {
    // An expired token, or one without a customer, is of no use: the cookie goes, and the sign-in page says the
    // session has expired, as it does after a 401
    if (token) $medusa.client.clearToken()

    return navigateTo(localePath({
      path: '/account/login',
      query: { redirect: to.fullPath, ...(token ? { reason: 'expired' } : {}) }
    }), { replace: true })
  }

  if (audience === 'guest' && signedIn) {
    return navigateTo(safeRedirectPath(to.query.redirect) ?? localePath('/account'), { replace: true })
  }
})
