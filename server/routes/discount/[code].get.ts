import type { Cart, DiscountLinkOutcome } from '#shared/cart'
import type { Market } from '#shared/types/market'
import type { HttpTypes } from '@medusajs/types'
import type { H3Event } from 'h3'

import { defaultMarket } from '#markets'
import {
  addPromotionCode,
  CART_COOKIE,
  cartCookieOptions,
  cartFailure,
  cleanCode,
  DISCOUNT_CODE_COOKIE,
  DISCOUNT_CODE_MAX_AGE,
  DISCOUNT_NOTICE_COOKIE,
  DISCOUNT_NOTICE_MAX_AGE,
  discountCookieOptions,
  findPromotion,
  formatDiscountNotice,
  isCartId,
  isUnknownCode,
  promotionOutcome
} from '#shared/cart'
import { withQuery } from 'ufo'

/** How long each request to Medusa may take, in seconds, before the shopper is sent on with an error */
const TIMEOUT = 5

/** What the route reads of a cart: whether it's still open, whether it holds anything, and its promotions */
const FIELDS = 'id,completed_at,items.id,promotions.id,promotions.code,promotions.is_automatic'

/** The cart of the cookie, or `null` when there's none, it no longer exists or it's already completed */
const readCart = async (event: H3Event, cartId: string | undefined): Promise<Cart | null> => {
  if (!isCartId(cartId)) return null

  try {
    const { cart } = await withTimeout(signal => useServerMedusa(event).client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${cartId}`, {
      query: { fields: FIELDS },
      signal
    }), TIMEOUT)

    return cart.completed_at ? null : cart
  } catch (error) {
    if (cartFailure(error) === 'missing') return null

    throw error
  }
}

/**
 * Applies the code to the visitor's cart, or to a new cart in their market, and says what became of it. Medusa only
 * keeps a code that takes something off the cart, so on a cart that holds nothing it can't stay: it then waits in a
 * cookie, and the browser applies it after the next add, see `DISCOUNT_CODE_COOKIE`
 */
const applyLink = async (event: H3Event, market: Market, typed: string, secure: boolean): Promise<{ outcome: DiscountLinkOutcome, code: string }> => {
  const medusa = useServerMedusa(event)

  let cart = await readCart(event, getCookie(event, CART_COOKIE))

  if (!cart) {
    cart = (await withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCartResponse>('/store/carts', {
      method: 'POST',
      body: { region_id: market.regionId, ...(market.storeLocale ? { locale: market.storeLocale } : {}) },
      query: { fields: FIELDS },
      signal
    }), TIMEOUT)).cart
  }

  // The cookie the browser would write, renewed like after any change, so the page that opens next reads this cart
  setCookie(event, CART_COOKIE, cart.id, cartCookieOptions(cart.id, secure))

  const present = findPromotion(cart, typed)

  if (present) return { outcome: 'applied', code: present.code }

  const cartId = cart.id

  try {
    const added = await addPromotionCode(typed, code => withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${cartId}/promotions`, {
      method: 'POST',
      body: { promo_codes: [code] },
      query: { fields: FIELDS },
      signal
    }), TIMEOUT).then(({ cart }) => cart as Cart))

    if (promotionOutcome(added.cart, added.code) !== 'inapplicable') return { outcome: 'applied', code: added.code }

    if (added.cart.items?.length) return { outcome: 'inapplicable', code: added.code }

    setCookie(event, DISCOUNT_CODE_COOKIE, added.code, discountCookieOptions(DISCOUNT_CODE_MAX_AGE, secure))

    return { outcome: 'pending', code: added.code }
  } catch (error) {
    if (isUnknownCode(error)) return { outcome: 'invalid', code: typed }

    throw error
  }
}

/**
 * A discount link, `/discount/<code>`, like one in an email: applies the code to the visitor's cart, or to a new cart
 * in their market, then sends them on with a 303 to the `redirect` (or `return_to`) parameter, which must be a path of
 * this site, or to their market's home page. The link's other query parameters, like `utm_*`, are passed on.
 *
 * The market comes from the market cookie, see `server/plugins/market.ts`. The page that opens says what became of the
 * code, from a cookie it reads once, see `DISCOUNT_NOTICE_COOKIE`. Never cached: the answer is the visitor's own
 */
export default defineEventHandler(async (event) => {
  // A discount link has no markdown version: `/discount/<code>.md` answers the 404 of any other path without one,
  // instead of applying `<code>.md` to a cart
  if (getRouterParam(event, 'code')?.endsWith('.md')) throw createError({ status: 404, statusText: 'Page not found' })

  setResponseHeader(event, 'cache-control', 'no-store')

  const market = event.context.market ?? defaultMarket
  const secure = getRequestProtocol(event, { xForwardedProto: true }) === 'https'
  const home = market.code === defaultMarket.code ? '/' : `/${market.code}`

  const { redirect, return_to: returnTo, ...query } = getQuery(event)
  const target = safeRedirectPath(redirect ?? returnTo) ?? home
  // Checked again with the query added, so the answer never leaves the site
  const location = safeRedirectPath(withQuery(target, query)) ?? target

  const code = cleanCode(getRouterParam(event, 'code', { decode: true }))

  if (!code) return sendRedirect(event, location, 303)

  const { medusa, public: { medusa: publicMedusa } } = useRuntimeConfig(event)
  let result: { outcome: DiscountLinkOutcome, code: string } = { outcome: 'error', code }

  // Without a backend, or a market built without one, the shopper is only told
  if ((medusa.backendUrl || publicMedusa.backendUrl) && market.regionId) {
    result = await applyLink(event, market, code, secure).catch(() => result)
  }

  setCookie(event, DISCOUNT_NOTICE_COOKIE, formatDiscountNotice(result.outcome, result.code), discountCookieOptions(DISCOUNT_NOTICE_MAX_AGE, secure))

  return sendRedirect(event, location, 303)
})
