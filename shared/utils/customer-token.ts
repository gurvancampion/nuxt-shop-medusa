/**
 * The cookie that keeps the customer's Medusa token, read by the browser and by the server render, see
 * `app/plugins/medusa.ts` and `server/utils/customer-token.ts`. It can't be HTTP-only: the browser's client reads it to
 * send the token with each request
 */
export const CUSTOMER_TOKEN_COOKIE = 'customer_token'

/** A token storage the SDK can call without waiting: every method reads or writes before it returns */
export interface CustomerTokenStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, token: string) => void
  removeItem: (key: string) => void
}

/** What the storefront reads from a token: the customer it belongs to, if any, and when it expires */
export interface CustomerTokenClaims {
  /** Empty for a token that has no customer yet, like the one registration returns */
  customerId?: string
  expiresAt?: Date
}

const decodeSegment = (segment: string) => {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=')

  return new TextDecoder().decode(Uint8Array.from(atob(base64), char => char.charCodeAt(0)))
}

/**
 * The claims of a Medusa token, read without checking its signature: only the backend can tell a valid token, which it
 * does on every request. This is enough to know whether the visitor looks signed in and when the cookie should expire
 */
export const readCustomerToken = (token: string | null | undefined): CustomerTokenClaims | undefined => {
  const payload = token?.split('.')[1]

  if (!payload) return

  try {
    const claims = JSON.parse(decodeSegment(payload)) as { actor_type?: unknown, actor_id?: unknown, exp?: unknown }

    return {
      customerId: claims.actor_type === 'customer' && typeof claims.actor_id === 'string' ? claims.actor_id : undefined,
      expiresAt: typeof claims.exp === 'number' ? new Date(claims.exp * 1000) : undefined
    }
  } catch {
    return undefined
  }
}

/** Whether a token belongs to a customer and hasn't expired yet */
export const isCustomerToken = (token: string | null | undefined) => {
  const claims = readCustomerToken(token)

  return !!claims?.customerId && (!claims.expiresAt || claims.expiresAt.getTime() > Date.now())
}

/**
 * The cookie's attributes: first-party on the whole site, `SameSite=Lax`, `Secure` when the page is served over HTTPS,
 * and gone when the token expires. A token without an expiry keeps the cookie until the browser closes
 */
export const customerTokenCookieOptions = (token: string | null, secure: boolean): CustomerTokenCookieOptions => ({
  path: '/',
  sameSite: 'lax',
  secure,
  // Removing the cookie writes it again, already expired
  ...(token ? { expires: readCustomerToken(token)?.expiresAt } : { maxAge: 0 })
})

export interface CustomerTokenCookieOptions {
  path: string
  sameSite: 'lax'
  secure: boolean
  expires?: Date
  maxAge?: number
}
