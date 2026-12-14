import type { Cart } from '#shared/cart'
import type { HttpTypes } from '@medusajs/types'
import type { Component } from 'vue'

// The payment providers the storefront implements. The payment step offers the providers Medusa enables for the
// cart's region that are listed here, in this order, and no other: a provider enabled in Medusa without a component
// here, like Stripe until its component lands, isn't offered.
//
// Each provider has one component, loaded only once it's offered, which the payment step renders under the provider's
// choice. It receives `CheckoutPaymentProps`, emits `ready` once the shopper can place the order with it, and exposes
// `CheckoutPaymentExposed`: "Place order" calls its `authorize()` before the cart is completed

/** What a provider's component receives */
export interface CheckoutPaymentProps {
  /** The cart, read with `CHECKOUT_CART_FIELDS` */
  cart: Cart
  /**
   * The cart's payment session for this provider, for its current total and currency, see `currentPaymentSession`.
   * Missing while it starts, and after a change to the cart until the new one has started
   */
  session?: HttpTypes.StorePaymentSession
  /** The order is being placed: the component takes no input meanwhile */
  disabled?: boolean
}

/** What a provider's component emits */
export interface CheckoutPaymentEmits {
  /** Whether the shopper can place the order with this provider now, like once a card form is complete */
  ready: [ready: boolean]
}

/** How authorizing went: on a failure the payment step shows the message, and the shopper stays on it */
export type CheckoutAuthorization = { ok: true } | { ok: false, message: string }

/** What a provider's component exposes */
export interface CheckoutPaymentExposed {
  /**
   * Called by "Place order", with the session started, before the cart is completed: whatever the provider needs
   * from the shopper's browser before Medusa can authorize the payment, like confirming a card with the provider
   */
  authorize: () => Promise<CheckoutAuthorization>
}

export interface CheckoutPaymentProvider {
  /** Medusa's id of the provider, like `pp_system_default` */
  id: string
  /** The key of its name in the `payment` section of the locale files, under which its component finds its own text */
  label: string
  icon: string
  /** It takes no money, like the manual provider: the choice says it's a test payment */
  test?: boolean
  /** Whether the storefront can offer it, like when a key it needs is configured */
  available?: () => boolean
  /** The provider's data for a new session, see `startPaymentSession` */
  sessionData?: (cart: Cart) => Record<string, unknown> | undefined
  component: () => Promise<Component>
}

export const CHECKOUT_PAYMENT_PROVIDERS: CheckoutPaymentProvider[] = [
  {
    // Medusa's built-in manual provider: it authorizes every payment without taking any, and the store captures it in
    // the admin. The demo enables it so an order can be placed with no payment account, the storefront calls it a test
    // payment. A store that doesn't enable it in a region never shows it there
    id: 'pp_system_default',
    label: 'manual',
    icon: 'i-lucide-flask-conical',
    test: true,
    component: () => import('~/components/checkout/payment/Manual.vue')
  }
]

/** The providers the payment step offers, from the ids Medusa enables for the region, see `listPaymentProviderIds` */
export const checkoutPaymentProviders = (enabled: string[]) =>
  CHECKOUT_PAYMENT_PROVIDERS.filter(provider => enabled.includes(provider.id) && provider.available?.() !== false)
