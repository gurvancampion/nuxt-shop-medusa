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

/**
 * Why completing the cart failed:
 * - `payment`: 200 with the cart and an error, still there after completing again
 * - `declined`: 400 `not_allowed`, "Session: … was not authorized with the provider.": the provider didn't authorize
 *   the payment. The manual provider always does; a card provider reads the session's status to know what to do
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
export type CompletionFailure = 'payment' | 'declined' | 'session' | 'stock' | 'shipping' | 'address' | 'empty' | 'missing' | 'owner' | 'busy' | 'unreachable' | 'unknown'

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

/** How long to wait before completing again, in milliseconds */
const RETRY_DELAY = 1500

/** Failures worth a second try: completing again is safe, it gives the order once there is one */
const RETRIED: Partial<Record<CompletionFailure, number>> = {
  payment: 1,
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

    return { type: 'failure', failure: completionFailure(error), status, message: message ?? '' }
  }
}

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
    default:
      return { message: failure }
  }
}
