import type { Cart } from '#shared/cart'
import type { HttpTypes } from '@medusajs/types'

// Checkout's operations on a Medusa cart, and what it reads from one. They are plain functions that take a Medusa
// client and a cart, so they work on any cart: the visitor's, through `useCheckout()` which runs them in the cart's
// queue, or another one, like a wallet payment's own cart. A cart here is read with `CHECKOUT_CART_FIELDS`

/**
 * What checkout's first step edits, see `CheckoutInformation`. `shipping` and `billing` are the address form's model,
 * see `AccountAddressForm`
 */
export interface CheckoutInformationState {
  email: string
  shipping: AddressInput
  billing: AddressInput
  /** The billing address is the shipping address */
  sameBilling: boolean
}

/** The steps of checkout, in order. The confirmation is a page of its own, see `app/pages/checkout/confirmation` */
export const CHECKOUT_STEPS = ['information', 'shipping', 'payment'] as const

export type CheckoutStepId = typeof CHECKOUT_STEPS[number]

/** Whether a value is a step, like the `step` query parameter */
export const isCheckoutStep = (value: unknown): value is CheckoutStepId => CHECKOUT_STEPS.includes(value as CheckoutStepId)

/** An address with what a parcel needs: the street, the city and the country */
export const isCompleteAddress = (address?: HttpTypes.StoreCartAddress | null) =>
  !!(address?.address_1 && address.city && address.country_code)

/**
 * The first step is done once the cart has the email and both addresses. Medusa sets the country of a region with a
 * single country on every cart, which isn't an address yet
 */
export const informationDone = (cart: Cart) =>
  !!cart.email && isCompleteAddress(cart.shipping_address) && isCompleteAddress(cart.billing_address)

/**
 * The shipping step is done once the cart has a shipping method. Medusa asks for one per shipping profile of the items:
 * the demo has one profile, and completing the cart says so when one is missing, see `completionFailure`
 */
export const shippingDone = (cart: Cart) => informationDone(cart) && (cart.shipping_methods?.length ?? 0) > 0

/** The first step the shopper still has to do: the payment step once the others are done */
export const firstOpenStep = (cart: Cart): CheckoutStepId =>
  !informationDone(cart) ? 'information' : !shippingDone(cart) ? 'shipping' : 'payment'

/** Whether the shopper can open a step: a step done, or the first one still to do */
export const stepReachable = (cart: Cart, step: CheckoutStepId) =>
  CHECKOUT_STEPS.indexOf(step) <= CHECKOUT_STEPS.indexOf(firstOpenStep(cart))

/**
 * Whether the cart has nothing to pay, like with a code that takes everything off: Medusa then completes it without a
 * payment session, see `validateCartPaymentsStep` in `@medusajs/core-flows`
 */
export const isFreeCart = (cart: Cart) => (cart.total ?? 0) <= 0 && (cart.credit_line_total ?? 0) >= 0

/**
 * The sessions Medusa completes the cart with, see `validateCartPaymentsStep`: one it can still authorize, and one
 * already authorized, captured or waiting for an authorization, like after a completion that failed later, which a new
 * session would cancel
 */
const USABLE_SESSION = new Set(['pending', 'requires_more', 'authorized', 'captured', 'pending_authorization'])

/**
 * The payment session checkout pays with: one of the provider, that Medusa can still authorize, for the cart's total and
 * currency as they are now. Medusa deletes the cart's sessions when its total or currency changes, so after such a
 * change there is none, and checkout starts a new one. Nothing when there is none
 */
export const currentPaymentSession = (cart: Cart, providerId: string) => cart.payment_collection?.payment_sessions?.find(session =>
  session.provider_id === providerId
  && USABLE_SESSION.has(session.status)
  && session.currency_code === cart.currency_code
  && Number(session.amount) === Number(cart.total))

/**
 * Sets the cart's email and addresses, `POST /store/carts/:id`. Medusa ties a guest's email to a customer without an
 * account, and drops a shipping method the new address can't use
 */
export const updateCheckoutCart = (client: MedusaClient, cartId: string, body: Pick<HttpTypes.StoreUpdateCart, 'email' | 'shipping_address' | 'billing_address'>, fields: string) =>
  client.store.cart.update(cartId, body, { fields }).then(({ cart }) => cart as Cart)

/** A shipping option of the cart, as the shipping step lists it */
export interface ShippingRate {
  id: string
  /** The option's name, translated in the cart's language */
  name: string
  /** Its type's description, like how long delivery takes */
  description?: string
  /** Its price in the cart's currency, as the store entered it. Missing for a calculated price that couldn't be had */
  amount?: number
  /** Priced by the fulfillment provider for this cart, `POST /store/shipping-options/:id/calculate` */
  calculated: boolean
  /** Medusa says the option's stock location doesn't have the items: it can't be chosen */
  unavailable: boolean
}

type ShippingOption = HttpTypes.StoreCartShippingOption & { insufficient_inventory?: boolean }

/**
 * The cart's shipping options as rates, cheapest first: `GET /store/shipping-options?cart_id=…` lists the options of
 * the service zones the cart's address is in, priced for the cart, and an empty list for an address outside every zone.
 * A calculated option (`price_type: calculated`) has no price in the list: its fulfillment provider prices it for the
 * cart, and an option it can't price stays in the list without a price, which can't be chosen
 */
export const listShippingRates = async (client: MedusaClient, cartId: string): Promise<ShippingRate[]> => {
  const { shipping_options: options } = await client.client.fetch<{ shipping_options: ShippingOption[] }>('/store/shipping-options', {
    query: { cart_id: cartId, fields: 'id,name,price_type,type.label,type.description' }
  })

  const rates = await Promise.all(options.map(async (option): Promise<ShippingRate> => {
    const calculated = option.price_type === 'calculated'
    let amount = typeof option.amount === 'number' ? option.amount : undefined

    if (calculated) {
      amount = await client.client.fetch<{ shipping_option: ShippingOption }>(`/store/shipping-options/${option.id}/calculate`, {
        method: 'POST',
        body: { cart_id: cartId },
        query: { fields: 'id' }
      }).then(({ shipping_option }) => typeof shipping_option.amount === 'number' ? shipping_option.amount : undefined, () => undefined)
    }

    return {
      id: option.id,
      name: option.name,
      description: option.type?.description || undefined,
      amount,
      calculated,
      unavailable: !!option.insufficient_inventory
    }
  }))

  return rates.sort((a, b) => (a.amount ?? Infinity) - (b.amount ?? Infinity))
}

/**
 * Sets the cart's shipping method, `POST /store/carts/:id/shipping-methods`. Medusa replaces the method of the same
 * shipping profile, prices a calculated option again, applies the promotions again, and deletes the payment sessions
 * when the total changes
 */
export const addShippingMethod = (client: MedusaClient, cartId: string, optionId: string, fields: string, data?: Record<string, unknown>) =>
  client.store.cart.addShippingMethod(cartId, { option_id: optionId, ...data ? { data } : {} }, { fields }).then(({ cart }) => cart as Cart)

/**
 * The payment providers enabled for a region, `GET /store/payment-providers?region_id=…`, as their ids. A provider can
 * also be disabled store-wide. Which of them the storefront can offer is `CHECKOUT_PAYMENT_PROVIDERS`'s business
 */
export const listPaymentProviderIds = async (client: MedusaClient, regionId: string): Promise<string[]> => {
  const { payment_providers: providers } = await client.store.payment.listPaymentProviders({ region_id: regionId })

  return providers
    // Medusa sends `is_enabled`, which its types leave out
    .filter(provider => (provider as { is_enabled?: boolean }).is_enabled !== false)
    .map(provider => provider.id)
}

/**
 * Starts a payment session with a provider: creates the cart's payment collection when it has none, then the session,
 * for the collection's amount, which is the cart's total. Medusa deletes the cart's other sessions first. Resolves with
 * the cart read again, with its collection
 */
export const startPaymentSession = async (client: MedusaClient, cart: Cart, providerId: string, fields: string, data?: Record<string, unknown>) => {
  await client.store.payment.initiatePaymentSession(cart, { provider_id: providerId, ...data ? { data } : {} })

  return client.store.cart.retrieve(cart.id, { fields }).then(({ cart }) => cart as Cart)
}
