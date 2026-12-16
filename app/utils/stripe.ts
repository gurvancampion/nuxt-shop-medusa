import type { Stripe, StripeElementLocale } from '@stripe/stripe-js'

// Stripe in the browser: its settings, and Stripe.js, loaded once and only when a payment needs it. Stripe.js is
// Stripe's script from `js.stripe.com`, which Stripe requires to be loaded from there rather than bundled. It runs
// Stripe's fraud checks while the shopper pays, and sets the cookies Stripe needs for them, which Stripe counts as
// strictly necessary for the payment: it isn't analytics, so checkout doesn't wait for cookie consent, see
// `useConsent`. A product page, where the wallet buttons sit but nobody is paying yet, loads it only once the visitor
// accepted cookies, see `ProductConfigurator`. It never loads on a page that takes no payment, nor without a
// publishable key

/** Stripe's settings, from the public runtime config: see `stripe` in `nuxt.config.ts` */
export const useStripeSettings = () => {
  const { stripe } = useRuntimeConfig().public

  return {
    /** Empty when Stripe isn't configured: no Stripe option shows */
    publishableKey: typeof stripe?.publishableKey === 'string' ? stripe.publishableKey.trim() : '',
    /**
     * The capture method matching the backend's Stripe provider. Elements created from a payment session's client
     * secret takes the intent's own, like the card payment's. Elements created without one, from an amount and a
     * currency like the wallet buttons', must be given this one, see `StripeCaptureMethod`
     */
    captureMethod: stripeCaptureMethod(stripe?.captureMethod)
  }
}

let loading: { key: string, stripe: Promise<Stripe> } | undefined

/**
 * Stripe.js for a publishable key, loaded on the first call and shared by every later one. Rejects when it can't be
 * loaded, like offline or blocked by an extension: the next call tries again. In the browser only
 */
export const loadStripeClient = (publishableKey: string): Promise<Stripe> => {
  if (loading?.key === publishableKey) return loading.stripe

  // With test keys, Stripe.js shows its sandbox assistant, a "stripe" button fixed to the bottom-right corner of every
  // page that loads it, where it covers and takes the clicks of the cart drawer's Checkout button, the buy panel's Add
  // to Cart and, on a phone, the consent banner's Accept and Place order. It's a tool for testing an integration that
  // live mode never shows: turned off with Stripe's documented option, so test mode shows the store as shoppers will
  // see it. See https://docs.stripe.com/sdks/stripejs-testing-assistant
  const stripe = import('@stripe/stripe-js/pure')
    .then(({ loadStripe }) => loadStripe(publishableKey, { developerTools: { assistant: { enabled: false } } }))
    .then((stripe) => {
      if (!stripe) throw new Error('Stripe.js is not available')

      return stripe
    })

  stripe.catch(() => {
    if (loading?.stripe === stripe) loading = undefined
  })

  loading = { key: publishableKey, stripe }

  return stripe
}

/** The language Stripe's elements and messages show in, from a market's language like `fr-FR`: Stripe takes `fr` */
export const stripeLocale = (language: string) => (language.split('-')[0]?.toLowerCase() || 'auto') as StripeElementLocale

/**
 * The return URL of a payment that leaves the site, like a bank's page: the return route, with the id of the cart being
 * paid, in the market's prefix. Stripe adds the payment's own parameters to it. See `app/pages/checkout/return.vue`
 */
export const stripeReturnUrl = (path: string, cartId: string) =>
  new URL(`${path}?${new URLSearchParams({ cart_id: cartId })}`, location.origin).href
