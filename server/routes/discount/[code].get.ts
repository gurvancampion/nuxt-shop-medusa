import { createCartCookie, getCartId } from '@shopify/hydrogen'
import { withQuery } from 'ufo'

export default defineEventHandler(async (event) => {
  const code = getRouterParam(event, 'code', { decode: true })
  const { redirect, return_to: returnTo, ...query } = getQuery(event)

  const { origin } = getRequestURL(event)
  const target = URL.parse(String(redirect ?? returnTo ?? '/'), origin)
  const location = withQuery(target?.origin === origin && !target.pathname.startsWith('//') ? `${target.pathname}${target.search}` : '/', query)

  if (!code) return sendRedirect(event, location, 303)

  const storefront = useStorefront(event)
  const cartId = getCartId({ cookie: getRequestHeader(event, 'cookie') })
  const { country, language } = event.context.shopifyLocale ?? {}

  // A cart that no longer exists, like after checkout, comes back as `null`, so the code goes on a new cart instead
  const updated = cartId
    ? (await storefront.request(`#graphql
        mutation ApplyDiscountCode($cartId: ID!, $discountCodes: [String!]!) {
          cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
            cart {
              id
            }
          }
        }
      `, {
        variables: { cartId, discountCodes: [code] }
      })).data?.cartDiscountCodesUpdate?.cart
    : undefined

  const cart = updated ?? (await storefront.request(`#graphql
    mutation CreateDiscountedCart($discountCodes: [String!]!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartCreate(input: { discountCodes: $discountCodes, buyerIdentity: { countryCode: $country } }) {
        cart {
          id
        }
      }
    }
  `, {
    variables: { discountCodes: [code], country, language }
  })).data?.cartCreate?.cart

  if (cart && cart.id !== cartId) appendResponseHeader(event, 'set-cookie', createCartCookie(cart.id))

  return sendRedirect(event, location, 303)
})
