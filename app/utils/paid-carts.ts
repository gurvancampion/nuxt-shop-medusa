import { isCartId } from '#shared/cart'

// The carts this browser saw paid without an order yet: the storefront's own record, since Medusa's payment session
// isn't one. Medusa deletes a cart's sessions when its total changes, like after a quantity changed in another tab, and
// can leave none after a completion that failed, like when an item sold out while Stripe's webhook was completing the
// cart. The payment is still taken, and a step that starts a new session would offer to pay that cart again.
//
// Once a cart is here, checkout never offers a payment form for it nor starts a payment session on its own: it only
// completes the cart again while the session that took the payment is still there, and otherwise says the payment was
// received, the order wasn't placed, not to pay again and how to reach the store, see `CheckoutPayment`. The record is
// released when the cart is completed, by the shopper, another tab or the webhook, once a page of this browser sees it
// completed, see `useCheckout().finish`. Nothing else releases it: a shopper who wants to go on shopping starts a new
// cart, and the paid one stays out of reach of a second payment.
//
// In `localStorage`, so it outlives a reload and every tab sees it, with a `storage` event when another tab writes it.
// It holds cart ids, the provider and a date: no secret, no payment id. Another browser or device with the same cart
// can't know about it. Read in the browser only, after hydration: the server renders as if nothing was recorded

const STORAGE_KEY = 'checkout:paid-carts'

/** How many carts are kept: the oldest go first. A browser has a few carts in its life, not hundreds */
const LIMIT = 50

export interface PaidCart {
  /** The payment provider that took the payment, like `pp_stripe_stripe` */
  provider: string
  /** When it was recorded, in milliseconds since the epoch */
  at: number
}

type PaidCarts = Record<string, PaidCart>

const isPaidCart = (value: unknown): value is PaidCart =>
  !!value && typeof value === 'object'
  && typeof (value as PaidCart).provider === 'string'
  && typeof (value as PaidCart).at === 'number'

const readStorage = (): PaidCarts => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')

    if (!parsed || typeof parsed !== 'object') return {}

    return Object.fromEntries(Object.entries(parsed).filter(([id, entry]) => isCartId(id) && isPaidCart(entry)))
  } catch {
    // Storage off, full or holding something else: nothing recorded
    return {}
  }
}

const writeStorage = (carts: PaidCarts) => {
  try {
    if (Object.keys(carts).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(carts))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage off: the record lasts as long as the page
  }
}

// One copy for the page, filled once in the browser. The server never fills it, so it stays empty there
const carts = ref<PaidCarts>({})
let listening = false

/**
 * The paid carts of this browser. `load()` reads them, from `onMounted` so the page hydrates as the server rendered it,
 * and follows what other tabs write
 */
export const usePaidCarts = () => {
  const load = () => {
    if (!import.meta.client) return

    carts.value = readStorage()

    if (listening) return

    listening = true
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === STORAGE_KEY) carts.value = readStorage()
    })
  }

  /** The record of a cart, or `undefined` when this browser never saw it paid */
  const get = (cartId?: string | null) => cartId ? carts.value[cartId] : undefined

  /** Records that the cart's payment went through, with the provider that took it */
  const mark = (cartId: string, provider: string) => {
    if (!import.meta.client) return

    const next = { ...readStorage(), [cartId]: { provider, at: Date.now() } }
    const kept = Object.entries(next).sort(([, a], [, b]) => b.at - a.at).slice(0, LIMIT)

    carts.value = Object.fromEntries(kept)
    writeStorage(carts.value)
  }

  /** Forgets a cart once it's completed: its order holds the payment */
  const release = (cartId: string) => {
    if (!import.meta.client) return

    const rest = Object.fromEntries(Object.entries(readStorage()).filter(([id]) => id !== cartId))

    carts.value = rest
    writeStorage(rest)
  }

  return { load, get, mark, release }
}
