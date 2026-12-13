import type { H3Event } from 'h3'

/**
 * The customer's token on the server, kept in the token cookie, see `shared/utils/customer-token.ts`. One storage per
 * request, shared by the Medusa client of the server routes and the one of the server render, which gets it from
 * `server/plugins/customer-token.ts`. A token set or removed during the request is what the rest of the request reads.
 *
 * A cached page is rendered without the visitor's cookies and its response is the same for every visitor: on a cached
 * route the storage holds no token, never reads or writes the cookie, and ignores any token set during the render
 */
export const useCustomerTokenStorage = (event: H3Event): CustomerTokenStorage => {
  if (!event.context.customerToken) {
    // `undefined` until the token is set or removed during this request
    let changed: string | null | undefined

    const secure = () => getRequestProtocol(event, { xForwardedProto: true }) === 'https'

    event.context.customerToken = {
      getItem: () => {
        if (event.context.cached) return null
        if (changed !== undefined) return changed

        return getCookie(event, CUSTOMER_TOKEN_COOKIE) || null
      },
      setItem: (_key, token) => {
        if (event.context.cached) return

        changed = token
        setCookie(event, CUSTOMER_TOKEN_COOKIE, token, customerTokenCookieOptions(token, secure()))
      },
      removeItem: () => {
        if (event.context.cached) return

        changed = null
        deleteCookie(event, CUSTOMER_TOKEN_COOKIE, customerTokenCookieOptions(null, secure()))
      }
    }
  }

  return event.context.customerToken
}
