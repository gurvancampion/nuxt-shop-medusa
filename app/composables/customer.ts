import type { HttpTypes } from '@medusajs/types'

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
 * - `error`: anything else, like the backend being unreachable
 */
export type CustomerAuthFailure = 'invalid' | 'unsupported' | 'incomplete' | 'exists' | 'error'

/** The session state, filled by `app/plugins/customer-session.ts` and kept up to date by `app/plugins/medusa.ts` */
export const useCustomerSessionState = () => useState<CustomerSession>('customer-session', () => ({
  ready: false,
  signedIn: false
}))

/** Whether a request failed because the token is missing, expired or no longer valid */
export const isUnauthorized = (error: unknown) => {
  const { status, statusCode, cause } = (error ?? {}) as { status?: number, statusCode?: number, cause?: { status?: number } }

  return status === 401 || statusCode === 401 || cause?.status === 401
}

// The data of the signed-in customer is kept under keys that start with `customer`, so it goes when the session ends
const clearCustomerData = () => clearNuxtData(key => key === 'customer' || key.startsWith('customer:'))

/**
 * The customer's session: sign in, register, sign out and reset a password with Medusa's email and password provider.
 * The token goes in the token cookie through the Medusa client, see `app/plugins/medusa.ts`
 */
export const useCustomerSession = () => {
  const medusa = useMedusa()
  const state = useCustomerSessionState()
  const localePath = useLocalePath()
  const route = useRoute()

  /** The sign-in page, coming back to `redirect` afterwards */
  const signInPath = (redirect?: string, reason?: 'expired') => localePath({
    path: '/account/login',
    query: {
      ...(redirect ? { redirect } : {}),
      ...(reason ? { reason } : {})
    }
  })

  const signIn = async ({ email, password }: { email: string, password: string }): Promise<CustomerAuthFailure | undefined> => {
    let answer: Awaited<ReturnType<typeof medusa.auth.login>>

    try {
      answer = await medusa.auth.login('customer', 'emailpass', { email, password })
    } catch (error) {
      // Medusa answers 401 both for an unknown email and for a wrong password
      return isUnauthorized(error) ? 'invalid' : 'error'
    }

    // A redirect to a third-party provider, or a token that still needs a verification or a second factor, which the
    // SDK has already stored: it can't be used as a session here
    if (typeof answer !== 'string') {
      medusa.client.clearToken()

      return 'unsupported'
    }

    // The identity exists but its customer was never created, like after a registration that stopped halfway.
    // Registering again with the same email and password finishes it
    if (!isCustomerToken(answer)) {
      medusa.client.clearToken()

      return 'incomplete'
    }

    clearCustomerData()
  }

  /**
   * Registration takes three calls: registering gives a token that has no customer yet, which creates the customer,
   * then refreshing the token gives one for that customer. If creating the customer fails, the first token is removed
   */
  const register = async ({ email, password, firstName, lastName }: { email: string, password: string, firstName?: string, lastName?: string }): Promise<CustomerAuthFailure | undefined> => {
    try {
      await medusa.auth.register('customer', 'emailpass', { email, password })
    } catch (error) {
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

        return
      }
    } catch {
      // Signing in gives a customer token too
    }

    return await signIn({ email, password })
  }

  /** Removes the token cookie. A JWT can't be revoked: the backend accepts it until it expires */
  const signOut = async () => {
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
const toCustomerRequestError = (error: unknown) => {
  const { status } = (error ?? {}) as { status?: unknown }

  return createError({ status: typeof status === 'number' ? status : 500 })
}

/**
 * Data of the signed-in customer, rendered on the server, like their orders. Its key starts with `customer:` so it goes
 * when the session ends. A 401 removes the token and sends the visitor to sign in instead of showing an error
 */
export const useCustomerData = async <T>(key: `customer:${string}` | 'customer', handler: (medusa: MedusaClient) => Promise<T>) => {
  const nuxtApp = useNuxtApp()
  const medusa = useMedusa()
  const { expire } = useCustomerSession()

  const result = await useAsyncData<T>(key, () => handler(medusa).catch((error) => {
    throw toCustomerRequestError(error)
  }))

  // The server render has lost the app's context after the `await`
  if (isUnauthorized(result.error.value)) await nuxtApp.runWithContext(expire)

  return result
}

/** The signed-in customer, see `useCustomerData` */
export const useCustomer = () => useCustomerData<HttpTypes.StoreCustomer>('customer', medusa => medusa.store.customer.retrieve().then(({ customer }) => customer))
