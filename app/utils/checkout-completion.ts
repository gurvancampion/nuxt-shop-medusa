import type { Cart } from '#shared/cart'

// Completing a cart, `POST /store/carts/:id/complete`, and what each outcome means for the page. One module, so a
// payment provider with outcomes of its own, like a card that needs another step, adds them here.
//
// Medusa answers in three ways (see `completeCartWorkflow` and the complete route in Medusa v2.23.2):
// - 200 with `type: order`: the order. Also for a cart already completed, by another tab or a webhook: completing twice
//   gives the same order. Two completions at the same time wait for each other on the cart's lock
// - 200 with `type: cart` and an error: Medusa couldn't authorize the payment with the provider, like a provider it
//   couldn't reach. The session is unchanged and the payment may have gone through, so completing again is the answer
// - An HTTP error for everything else, like no stock left, a missing shipping method or a missing payment session. The
//   cart is unchanged. The SDK's error keeps the status and the message, not Medusa's `type`, so the messages are
//   matched, as Medusa v2.23.2 words them, like `cartFailure` does
//
// With a provider that can refuse, like Stripe, a payment that isn't authorized is a 400 `not_allowed`, "… was not
// authorized with the provider": declined, waiting for the shopper's bank, never confirmed, canceled or still
// processing. Medusa stores the session's new status before it answers, so the session's status says which, see
// `paymentFailure`

/**
 * Why completing the cart failed:
 * - `payment`: 200 with the cart and an error, still there after completing again
 * - `declined`: 400 `not_allowed`, "Session: … was not authorized with the provider.", the session now `error` or
 *   `canceled`: the provider refused the payment, nothing was charged. The payment step starts a new session once the
 *   cart is read again: completing again with this one answers `session`. The manual provider always authorizes
 * - `requires_more`: the same 400, the session now `requires_more`: the shopper's bank asks for one more step, like an
 *   authentication. The payment step has the provider finish it on the same session, then completes again
 * - `pending`: the same 400, the session still `pending`: the payment is still processing, like a bank debit.
 *   Completing again once it's confirmed gives the order, and Stripe's webhook completes it by itself
 * - `unpaid`: the same 400, the session still `pending` and the provider still waiting for a payment method: nobody
 *   paid, like a return address opened for a payment that was never made. Nothing was charged
 * - `session`: 400 `invalid_data`, no payment session Medusa can authorize, "Payment sessions are required to complete
 *   cart" or "Payment collection has not been initiated for cart": Medusa deleted it after a change to the cart's total,
 *   like one made in another tab, or the provider is no longer enabled in the region
 * - `stock`: 400 `not_allowed`, "Some variant does not have the required inventory" when the cart is checked, or "Not
 *   enough stock available for item …" when the order reserves its items
 * - `shipping`: 400 `invalid_data`, no shipping method, or none for a shipping profile of the items
 * - `address`: 400 `invalid_data`, the shipping address has no country to compute the tax from
 * - `empty`: 400 `invalid_data`, "Cannot complete a cart with no items"
 * - `missing`: 404, the cart no longer exists
 * - `owner`: not sent, a signed-in customer's cart whose customer is someone else, or can't be told, see
 *   `useCart().mayOrder`
 * - `busy`: 409, another completion of the cart hadn't finished, still after trying again
 * - `unreachable`: no answer, like the backend being down, still after trying again
 * - `unknown`: anything else, like a 500
 */
export type CompletionFailure = 'payment' | 'declined' | 'requires_more' | 'pending' | 'unpaid' | 'session' | 'stock' | 'shipping' | 'address' | 'empty' | 'missing' | 'owner' | 'busy' | 'unreachable' | 'unknown'

export type CompletionOutcome
  = | { type: 'order', orderId: string }
    | { type: 'failure', failure: CompletionFailure, status?: number, message: string }

/** Why a request to complete the cart failed, from Medusa's error, see `CompletionFailure` */
export const completionFailure = (error: unknown): CompletionFailure => {
  const { status, message } = (error ?? {}) as { status?: unknown, message?: unknown }
  const text = typeof message === 'string' ? message : ''

  if (typeof status !== 'number') return 'unreachable'
  if (status === 404) return 'missing'
  if (status === 409) return 'busy'
  if (status !== 400) return 'unknown'
  if (/was not authorized with the provider/i.test(text)) return 'declined'
  if (/payment session|payment collection|payment provider/i.test(text)) return 'session'
  if (/required inventory|not enough stock/i.test(text)) return 'stock'
  if (/shipping method|shipping profile/i.test(text)) return 'shipping'
  if (/shipping address|calculate taxes/i.test(text)) return 'address'
  if (/no items/i.test(text)) return 'empty'

  return 'unknown'
}

/** A payment session as `paymentFailure` reads it: Medusa's status, and the provider's data Medusa stored with it */
export interface PaymentSessionState {
  status: string
  data?: Record<string, unknown> | null
}

/**
 * What a payment that wasn't authorized, `declined` from `completionFailure`, is once the cart's payment sessions are
 * read again, see `CompletionFailure`. A status that doesn't say, like a session read while a webhook authorized it,
 * is `unknown`, which completes again.
 *
 * Medusa marks `pending` both a payment still processing and one nobody made. It stores the provider's answer in the
 * session's data when it tries to authorize, so Stripe's status there tells them apart: `requires_payment_method`
 * without an error is a payment intent nobody confirmed. A refused one has an error, and Medusa marks it `error`
 */
export const paymentFailure = (sessions: PaymentSessionState[]): CompletionFailure => {
  const statuses = sessions.map(session => session.status)

  if (statuses.includes('requires_more')) return 'requires_more'
  if (sessions.some(session => session.status === 'pending' && session.data?.status === 'requires_payment_method')) return 'unpaid'
  if (statuses.includes('pending') || statuses.includes('pending_authorization')) return 'pending'
  if (statuses.length && statuses.every(status => status === 'error' || status === 'canceled')) return 'declined'

  return 'unknown'
}

/**
 * Whether a cart's payment went through, read from its sessions as Medusa stored them: the provider of the session
 * that took it, else `undefined`. Medusa marks a session `authorized` or `captured` once it authorized it, and stores
 * the provider's answer in its data when it tries to: Stripe's `succeeded` or `requires_capture` is a payment taken
 * even when completing the cart failed afterwards. A session Medusa deleted, like after a change to the total, can't
 * say: the storefront's own record does, and the cart's metadata once checkout wrote it, see `usePaidCarts`. Never
 * rejects: a cart that can't be read says nothing
 */
export const readPaymentReceived = (client: MedusaClient, cartId: string): Promise<string | undefined> => client.store.cart
  .retrieve(cartId, { fields: 'id,metadata,payment_collection.payment_sessions.provider_id,payment_collection.payment_sessions.status,payment_collection.payment_sessions.data' })
  .then(({ cart }) => cartMarkedPaid(cart) ?? (cart.payment_collection?.payment_sessions ?? []).find(session =>
    session.status === 'authorized' || session.status === 'captured'
    || session.data?.status === 'succeeded' || session.data?.status === 'requires_capture')?.provider_id, () => undefined)

/**
 * Whether Medusa refunded the cart's payment in full. Medusa refunds a payment it captured when completing the cart then
 * fails, which only happens once Stripe's webhook got the payment: the webhook authorizes and captures it, completes the
 * cart, and on a failure, like an item sold out, refunds what it captured, see `compensatePaymentIfNeededStep` in Medusa
 * v2.23.2. A failure of the storefront's own completion comes before the payment is authorized, and refunds nothing.
 * Read with `payment_collection.*`: Medusa leaves the amounts out when they're named one by one
 */
export const isRefunded = (cart?: Pick<Cart, 'payment_collection'> | null) => {
  const captured = Number(cart?.payment_collection?.captured_amount ?? 0)
  const refunded = Number(cart?.payment_collection?.refunded_amount ?? 0)

  return refunded > 0 && refunded >= captured
}

/** Reads whether the cart's payment was refunded, see `isRefunded`. Never rejects: a cart that can't be read wasn't */
export const readRefunded = (client: MedusaClient, cartId: string): Promise<boolean> => client.store.cart
  .retrieve(cartId, { fields: 'id,payment_collection.*' })
  .then(({ cart }) => isRefunded(cart as Cart), () => false)

/** How often, and how far apart in milliseconds, a paid cart without an order is read again for Medusa's refund */
const REFUND_TRIES = 6
const REFUND_DELAY = 4000

/**
 * Waits for Medusa's refund of a paid cart whose order wasn't placed, see `isRefunded`: Stripe's webhook gets to the
 * payment a few seconds after the shopper, and when it can't place the order either, Medusa refunds it. `check` reads
 * the cart, until it says the payment was refunded, for half a minute at most, and while `active` says the page still
 * shows the cart. Resolves with whether it was
 */
export const waitForRefund = async (check: () => Promise<boolean>, active: () => boolean): Promise<boolean> => {
  for (let tries = 0; tries < REFUND_TRIES; tries++) {
    await wait(REFUND_DELAY)

    if (!active()) return false
    if (await check().catch(() => false)) return true
  }

  return false
}

/** How long to wait before completing again, in milliseconds */
const RETRY_DELAY = 1500

/** Failures worth a second try: completing again is safe, it gives the order once there is one */
const RETRIED: Partial<Record<CompletionFailure, number>> = {
  payment: 1,
  pending: 1,
  busy: 2,
  unreachable: 1,
  unknown: 1
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** The completions on their way, so a second click or a second caller waits for the first instead of sending another */
const running = new Map<string, Promise<CompletionOutcome>>()

const completeOnce = async (client: MedusaClient, cartId: string): Promise<CompletionOutcome> => {
  try {
    const result = await client.store.cart.complete(cartId, { fields: 'id' })

    if (result.type === 'order') return { type: 'order', orderId: result.order.id }

    return { type: 'failure', failure: 'payment', status: 200, message: result.error?.message ?? '' }
  } catch (error) {
    const { status, message } = (error ?? {}) as { status?: number, message?: string }
    let failure = completionFailure(error)

    if (failure === 'declined') failure = await readPaymentFailure(client, cartId)

    return { type: 'failure', failure, status, message: message ?? '' }
  }
}

/** The cart's sessions read again after a payment that wasn't authorized, see `paymentFailure` */
const readPaymentFailure = (client: MedusaClient, cartId: string): Promise<CompletionFailure> => client.store.cart
  .retrieve(cartId, { fields: 'id,payment_collection.payment_sessions.status,payment_collection.payment_sessions.data' })
  .then(({ cart }) => paymentFailure(cart.payment_collection?.payment_sessions ?? []), () => 'unknown')

/**
 * Completes a cart, and completes it again after a short wait when the first answer may not be the last, see
 * `RETRIED`. One completion per cart at a time. It never rejects: a failure is an outcome, see `completionAction`
 */
export const completeCart = (client: MedusaClient, cartId: string): Promise<CompletionOutcome> => {
  const existing = running.get(cartId)

  if (existing) return existing

  const run = (async () => {
    const tries = new Map<CompletionFailure, number>()

    for (;;) {
      const outcome = await completeOnce(client, cartId)

      if (outcome.type === 'order') return outcome

      const tried = tries.get(outcome.failure) ?? 0

      if (tried >= (RETRIED[outcome.failure] ?? 0)) return outcome

      tries.set(outcome.failure, tried + 1)
      await wait(RETRY_DELAY)
    }
  })().finally(() => running.delete(cartId))

  running.set(cartId, run)

  return run
}

/**
 * What the payment step does after a failure: the shopper stays on it with the message, and the cart, which Medusa
 * left as it was, is read again, so the page shows what it holds now, like a session Medusa deleted or the stock that
 * is left. `link` points the shopper to where they can fix it
 */
export interface CompletionAction {
  /** The key of the message in the `checkout.errors` section */
  message: CompletionFailure
  link?: 'cart' | 'shipping' | 'information' | 'home'
}

export const completionAction = (failure: CompletionFailure): CompletionAction => {
  switch (failure) {
    case 'stock':
    case 'empty':
      return { message: failure, link: 'cart' }
    case 'shipping':
      return { message: failure, link: 'shipping' }
    case 'address':
      return { message: failure, link: 'information' }
    case 'missing':
      return { message: failure, link: 'home' }
    case 'unpaid':
      return { message: 'payment' }
    default:
      return { message: failure }
  }
}
