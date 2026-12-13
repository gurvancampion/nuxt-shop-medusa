/**
 * The customer's token in the browser, kept in the token cookie the server render reads too, see
 * `shared/utils/customer-token.ts`. It writes `document.cookie` before returning, since the SDK doesn't wait for its
 * storage after registration, sign-in and sign-out, and its next request reads the token straight back
 */
export const createBrowserCustomerTokenStorage = (): CustomerTokenStorage => {
  const write = (token: string | null) => {
    const options = customerTokenCookieOptions(token, location.protocol === 'https:')

    document.cookie = [
      `${CUSTOMER_TOKEN_COOKIE}=${token ? encodeURIComponent(token) : ''}`,
      `Path=${options.path}`,
      'SameSite=Lax',
      ...(options.expires ? [`Expires=${options.expires.toUTCString()}`] : []),
      ...(options.maxAge !== undefined ? [`Max-Age=${options.maxAge}`] : []),
      ...(options.secure ? ['Secure'] : [])
    ].join('; ')
  }

  return {
    getItem: () => {
      const prefix = `${CUSTOMER_TOKEN_COOKIE}=`
      const value = document.cookie.split('; ').find(cookie => cookie.startsWith(prefix))?.slice(prefix.length)

      if (!value) return null

      // A value that isn't valid percent-encoding is no token. Signing in writes over it
      try {
        return decodeURIComponent(value)
      } catch {
        return null
      }
    },
    setItem: (_key, token) => write(token),
    removeItem: () => write(null)
  }
}
