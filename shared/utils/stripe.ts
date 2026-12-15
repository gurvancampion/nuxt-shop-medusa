import { toMinorUnits } from './money'

// What the storefront shares with Medusa's Stripe provider (`@medusajs/payment-stripe` at v2.23.2): how an amount
// becomes Stripe's, and the capture setting. Plain functions, for the card payment's component, the return route and
// the wallet buttons alike

// The currencies the provider doesn't scale by 100, as `getSmallestUnit` lists them in
// `packages/modules/providers/payment-stripe/src/utils/get-smallest-unit.ts`. The provider's lists, not Stripe's own
// or `Intl`'s: the amount compared is the one the provider charges. `Intl` gives ISK and UGX no decimals, for example,
// and the provider sends them with two
const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'])
const THREE_DECIMAL = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'OMR', 'TND'])
// Two-decimal amounts Stripe only takes in whole units, ending in 00
const WHOLE_UNIT_TWO_DECIMAL = new Set(['ISK', 'UGX'])

/**
 * A Medusa amount, in its currency's major unit like `62.89325` dollars, as Medusa's Stripe provider sends it to
 * Stripe, in the minor unit like `6289`: what the shopper is charged for it. The provider's `getSmallestUnit` rules:
 * - zero-decimal currencies, like JPY, aren't scaled: `1234.5` yen is `1235`
 * - three-decimal currencies, like KWD, are scaled by 1000, then rounded up to the next ten: `1.2341` is `1240`
 * - ISK and UGX are rounded to whole units, then scaled by 100: `1234.5` krónur is `123500`
 * - every other currency is scaled by 100
 *
 * Rounded half up from the amount's decimal value, like the provider, which reads it as a decimal number: see
 * `toMinorUnits`, which rounds the same for an amount Stripe charges, one of 0 or more. Compare a session's
 * `data.amount` with this, never with `total * 100`. Throws a `RangeError` for an amount that isn't a finite number
 */
export const toStripeAmount = (amount: number, currencyCode: string) => {
  const currency = currencyCode.toUpperCase()

  if (WHOLE_UNIT_TWO_DECIMAL.has(currency)) return toMinorUnits(toMinorUnits(amount, 0), 2)
  if (ZERO_DECIMAL.has(currency)) return toMinorUnits(amount, 0)
  if (THREE_DECIMAL.has(currency)) return Math.ceil(toMinorUnits(amount, 3) / 10) * 10

  return toMinorUnits(amount, 2)
}

/**
 * Whether the amount and currency Stripe will charge, a payment intent's or a session's `data`, are those of a Medusa
 * total: the amount through `toStripeAmount`, the currency in any case
 */
export const isStripeAmountOf = (charged: { amount?: unknown, currency?: unknown }, total: number, currencyCode: string) =>
  typeof charged.amount === 'number'
  && typeof charged.currency === 'string'
  && charged.currency.toLowerCase() === currencyCode.toLowerCase()
  && charged.amount === toStripeAmount(total, currencyCode)

/**
 * The cookie that tells the return route Stripe said a payment went through, `redirect_status=succeeded`, which the
 * server takes off the URL with the rest of Stripe's parameters: the cart's id, for the return route's path only, for
 * ten minutes. The page records the payment and deletes it, see `usePaidCarts`
 */
export const PAID_RETURN_COOKIE = 'checkout_paid'

/**
 * How Stripe captures a payment, which must match the `capture` option of Medusa's Stripe provider: `automatic` for
 * `capture: true`, what the demo backend sets, `manual` for `capture: false`, the provider's default. Stripe refuses
 * to confirm a payment whose capture method differs from the one Elements was created with. Stripe.js also takes
 * `automatic_async`, which Stripe refused against the provider's `automatic` intents: it's never used.
 *
 * The card form is created from the intent's client secret, so it captures as the intent says, and the setting only
 * makes `nuxt dev` warn when the two differ. The wallet buttons' Elements, created before any intent exists, take it
 * from here: a mismatch makes Stripe refuse their payment at confirm
 */
export type StripeCaptureMethod = 'automatic' | 'manual'

/** The capture setting from a value like `NUXT_PUBLIC_STRIPE_CAPTURE_METHOD`: `manual` or, by default, `automatic` */
export const stripeCaptureMethod = (value: unknown): StripeCaptureMethod =>
  typeof value === 'string' && value.trim().toLowerCase() === 'manual' ? 'manual' : 'automatic'
