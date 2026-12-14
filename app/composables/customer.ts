import type { AsyncDataOptions } from '#app'
import type { HttpTypes } from '@medusajs/types'
import type { MaybeRefOrGetter } from 'vue'

export interface CustomerSession {
  /** Whether `signedIn` has been read from the token cookie. A cached page reads it in the browser once hydrated */
  ready: boolean
  /** Whether the token cookie holds an unexpired customer token. Only the backend can tell whether it's still valid */
  signedIn: boolean
}

/**
 * Why signing in, registering or resetting the password didn't work, see the `signIn.error` strings:
 * - `invalid`: wrong email or password, the same answer for an email that has no account. For a reset, the link has
 *   expired or was already used
 * - `unsupported`: the backend asks for a step this storefront doesn't offer, like email verification or a second factor
 * - `incomplete`: the email and password are right, but registration stopped before the customer was created
 * - `exists`: registration was refused, usually because the email already has an account
 * - `created`: registration created the account but couldn't sign the customer in: they sign in themselves
 * - `error`: anything else, like the backend being unreachable
 *
 * Whatever the failure, no token is left in the cookie unless a customer was already signed in
 */
export type CustomerAuthFailure = 'invalid' | 'unsupported' | 'incomplete' | 'exists' | 'created' | 'error'

/** The session state, filled by `app/plugins/customer-session.ts` and kept up to date by `app/plugins/medusa.ts` */
export const useCustomerSessionState = () => useState<CustomerSession>('customer-session', () => ({
  ready: false,
  signedIn: false
}))

/** The HTTP status of a failed request: the SDK's `FetchError` has `status`, a Nuxt error `statusCode`, a wrapped one its `cause` */
const statusOf = (error: unknown): number | undefined => {
  const { status, statusCode, cause } = (error ?? {}) as { status?: unknown, statusCode?: unknown, cause?: { status?: unknown } }

  return [status, statusCode, cause?.status].find((value): value is number => typeof value === 'number')
}

/** Whether a request failed because the token is missing, expired or no longer valid */
export const isUnauthorized = (error: unknown) => statusOf(error) === 401

/** The data of the signed-in customer is kept under keys that start with `customer`, so it goes when the session ends */
export const clearCustomerData = () => clearNuxtData(key => key === 'customer' || key.startsWith('customer:'))

/**
 * The customer's session: sign in, register, sign out and reset a password with Medusa's email and password provider.
 * The token goes in the token cookie through the Medusa client, see `app/plugins/medusa.ts`
 */
export const useCustomerSession = () => {
  const medusa = useMedusa()
  const state = useCustomerSessionState()
  const localePath = useLocalePath()
  const route = useRoute()
  const cart = useCart()

  /** The sign-in page, coming back to `redirect` afterwards */
  const signInPath = (redirect?: string, reason?: 'expired') => localePath({
    path: '/account/login',
    query: {
      ...(redirect ? { redirect } : {}),
      ...(reason ? { reason } : {})
    }
  })

  // After a failure: a token that isn't a signed-in customer's, like the one registration gives, is removed
  const discardUnusableToken = async () => {
    if (!isCustomerToken(await medusa.client.getToken())) medusa.client.clearToken()
  }

  const signIn = async ({ email, password }: { email: string, password: string }): Promise<CustomerAuthFailure | undefined> => {
    let answer: Awaited<ReturnType<typeof medusa.auth.login>>

    try {
      answer = await medusa.auth.login('customer', 'emailpass', { email, password })
    } catch (error) {
      await discardUnusableToken()

      // Medusa answers 401 both for an unknown email and for a wrong password
      return isUnauthorized(error) ? 'invalid' : 'error'
    }

    // A redirect to a third-party provider, which stores nothing, or a token that still needs a verification or a
    // second factor, which the SDK has already stored in place of any earlier one: it can't be used as a session here
    if (typeof answer !== 'string') {
      if ('location' in answer) await discardUnusableToken()
      else medusa.client.clearToken()

      return 'unsupported'
    }

    // The identity exists but its customer was never created, like after a registration that stopped halfway.
    // Registering again with the same email and password finishes it
    if (!isCustomerToken(answer)) {
      medusa.client.clearToken()

      return 'incomplete'
    }

    clearCustomerData()

    // The cart filled before signing in becomes the customer's before the next page opens, like checkout. It waits a
    // few seconds at most, and the next pages try again if the backend didn't answer in time
    await cart.claim()
  }

  /**
   * Registration takes three calls: registering gives a token that has no customer yet, which creates the customer,
   * then refreshing the token gives one for that customer, or signing in does if refreshing fails. If creating the
   * customer or both of the last calls fail, the first token is removed
   */
  const register = async ({ email, password, firstName, lastName }: { email: string, password: string, firstName?: string, lastName?: string }): Promise<CustomerAuthFailure | undefined> => {
    try {
      await medusa.auth.register('customer', 'emailpass', { email, password })
    } catch (error) {
      await discardUnusableToken()

      return isUnauthorized(error) ? 'exists' : 'error'
    }

    try {
      await medusa.store.customer.create({ email, first_name: firstName, last_name: lastName })
    } catch {
      medusa.client.clearToken()

      return 'error'
    }

    try {
      const answer = await medusa.auth.refresh()

      if (isCustomerToken(answer.token)) {
        clearCustomerData()
        await cart.claim()

        return
      }
    } catch {
      // Signing in gives a customer token too
    }

    // The account exists either way. If signing in fails too, which has removed the first token, the visitor is asked
    // to sign in themselves, unless signing in needs a step this storefront doesn't offer
    const failure = await signIn({ email, password })

    if (!failure) return

    return failure === 'unsupported' ? 'unsupported' : 'created'
  }

  /**
   * Removes the token cookie. A JWT can't be revoked: the backend accepts it until it expires.
   *
   * The cart is forgotten too, like on a shared computer: it holds the customer's email and addresses once checkout
   * started, Medusa can't hand it back to a guest, and it would hand it to the next customer who signs in. The cart
   * stays the customer's in Medusa, but the storefront can't find it again: the next visitor starts an empty one. So
   * is the last order this tab placed, which checkout links to once the cart is empty. Both go at once, without
   * waiting for a request on the cart, which can't bring it back when it answers, see `useCart().abandon`
   */
  const signOut = async () => {
    cart.abandon()
    forgetLastOrder()

    await medusa.auth.logout()

    clearCustomerData()

    if (route.meta.customer === 'required') await navigateTo(localePath('/'))
  }

  /**
   * For a customer request that answered 401: the token has expired or is no longer valid, like after a password
   * reset. Removes it and sends the visitor to sign in, then back to this page
   */
  const expire = async () => {
    medusa.client.clearToken()

    clearCustomerData()

    return await navigateTo(signInPath(route.fullPath, 'expired'), { replace: true })
  }

  /**
   * Asks the backend for a reset link. It answers the same whether the email has an account or not, and only sends
   * the link if it has one. The market's URL prefix goes with it, so the link can open in the visitor's language
   */
  const requestPasswordReset = async (email: string) => {
    const prefix = localePath('/')

    try {
      await medusa.auth.resetPassword('customer', 'emailpass', {
        identifier: email,
        metadata: prefix === '/' ? {} : { market: prefix }
      })

      return true
    } catch {
      return false
    }
  }

  /** Sets a new password with the token of a reset link. The link works once, for 15 minutes */
  const resetPassword = async (token: string, password: string): Promise<CustomerAuthFailure | undefined> => {
    try {
      await medusa.auth.updateProvider('customer', 'emailpass', { password }, token)
    } catch (error) {
      return isUnauthorized(error) ? 'invalid' : 'error'
    }

    // Tokens issued before the new password stop working: the visitor signs in again
    medusa.client.clearToken()

    clearCustomerData()
  }

  return {
    signedIn: computed(() => state.value.signedIn),
    ready: computed(() => state.value.ready),

    signInPath,
    signIn,
    register,
    signOut,
    expire,
    requestPasswordReset,
    resetPassword
  }
}

/**
 * The error of a failed customer request, with its status only. A production server render hides any error it can't
 * trust behind a 500, the SDK's included, which would turn a 401 into an error page. The backend's message stays out
 * of the page's payload
 */
const toCustomerRequestError = (error: unknown) => createError({ status: statusOf(error) ?? 500 })

/**
 * Data of the signed-in customer, rendered on the server, like their orders. Its key starts with `customer:` so it goes
 * when the session ends, and can follow the route, like `() => \`customer:order:${route.params.id}\``. The options are
 * `useAsyncData`'s. A 401, on the first load or a later refresh, removes the token and sends the visitor to sign in
 * instead of showing an error. Later refreshes are watched when it's called in a component's setup
 */
export const useCustomerData = async <T>(
  key: MaybeRefOrGetter<`customer:${string}` | 'customer'>,
  handler: (medusa: MedusaClient) => Promise<T>,
  options?: Omit<AsyncDataOptions<T>, 'transform' | 'pick' | 'default'>
) => {
  const nuxtApp = useNuxtApp()
  const medusa = useMedusa()
  const { signedIn, expire } = useCustomerSession()
  // The calling component's scope, taken before the `await`: after it, Vue no longer knows which component this runs for
  const scope = getCurrentScope()

  const result = await useAsyncData<T>(key, () => handler(medusa).catch((error) => {
    throw toCustomerRequestError(error)
  }), options)

  // The server render has lost the app's context after the `await`
  if (isUnauthorized(result.error.value)) await nuxtApp.runWithContext(expire)

  // A 401 on a later refresh, in the browser. The watcher stops with the calling component (none is set up outside
  // one). Components that share a key all see the 401: the first one expires the session, which signs the visitor out
  if (import.meta.client) {
    scope?.run(() => watch(result.error, (error) => {
      if (isUnauthorized(error) && signedIn.value) nuxtApp.runWithContext(expire)
    }))
  }

  return result
}

/** The signed-in customer, see `useCustomerData` */
export const useCustomer = () => useCustomerData<HttpTypes.StoreCustomer>('customer', medusa => medusa.store.customer.retrieve().then(({ customer }) => customer))
