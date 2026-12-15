import type { Cart } from '#shared/cart'
import { isCartId } from '#shared/cart'

// The carts this browser saw paid without an order yet: the storefront's own record, since Medusa's payment session
// isn't one. Medusa deletes a cart's sessions when its total changes, like after a quantity changed in another tab, and
// can leave none after a completion that failed, like when an item sold out while Stripe's webhook was completing the
// cart. The payment is still taken, and a step that starts a new session would offer to pay that cart again.
//
// Once a cart is here, checkout never offers a payment form for it nor starts a payment session on its own: it only
// completes the cart again while the session that took the payment is still there, and otherwise says the payment was
// received, the order wasn't placed, not to pay again and how to reach the store, see `CheckoutPayment`. The record is
// released when an order is opened for the cart, by the shopper, another tab or the webhook, see
// `useCheckout().finish`, and a released cart is never recorded again, like by a tab whose card form finds its payment
// afterwards. Nothing else releases it: a shopper who wants to go on shopping starts a new cart, and the paid one stays
// out of reach of a second payment.
//
// In `localStorage`, so it outlives a reload and every tab sees it, with a `storage` event when another tab writes it.
// It holds cart ids, the provider and a date: no secret, no payment id. Read in the browser only, after hydration: the
// server renders as if nothing was recorded.
//
// The record also travels with the cart, best effort: once checkout shows a paid cart without an order, it writes the
// provider's id under `PAID_CART_KEY` in the cart's metadata, which every cart request already reads, so another
// browser or device holding the cart's id treats it as paid too. Medusa only deletes the payment sessions when the
// total or the currency changes, which a metadata update doesn't, and copies the metadata to the order. Nothing is
// written for an order placed normally.
//
// A wallet payment's own cart, from the product page, is recorded with `wallet`: no page leads back to it, so the
// product page's wallet shows its record in its own place until its order is opened, or the shopper starts a new order,
// which only sets `dismissed`, see `ExpressCheckout`. The record stays, so its return route still never offers to
// pay it again

const STORAGE_KEY = 'checkout:paid-carts'
const RELEASED_KEY = 'checkout:completed-carts'

/**
 * The key of the cart's metadata that says its payment went through without an order, with the provider's id. Anyone
 * holding the cart's id can write it through the Store API, like any of the cart's details: it can only make checkout
 * refuse to pay that cart, and say to contact the store
 */
export const PAID_CART_KEY = 'payment_received'

/** How many carts are kept: the oldest go first. A browser has a few carts in its life, not hundreds */
const LIMIT = 50

export interface PaidCart {
  /** The payment provider that took the payment, like `pp_stripe_stripe` */
  provider: string
  /** When it was recorded, in milliseconds since the epoch */
  at: number
  /** A wallet payment's own cart, see `useProductWalletCart` */
  wallet?: boolean
  /** The shopper started a new order, and the product page's wallet no longer shows this cart's record */
  dismissed?: boolean
}

type PaidCarts = Record<string, PaidCart>

const isFlag = (value: unknown) => value === undefined || typeof value === 'boolean'

const isPaidCart = (value: unknown): value is PaidCart =>
  !!value && typeof value === 'object'
  && typeof (value as PaidCart).provider === 'string'
  && typeof (value as PaidCart).at === 'number'
  && isFlag((value as PaidCart).wallet)
  && isFlag((value as PaidCart).dismissed)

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

const readReleased = (): string[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RELEASED_KEY) ?? '[]')

    return Array.isArray(parsed) ? parsed.filter(isCartId) : []
  } catch {
    return []
  }
}

const write = (key: string, value: unknown, empty: boolean) => {
  try {
    if (empty) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage off: the record lasts as long as the page
  }
}

/** The provider the cart's metadata says took its payment, see `PAID_CART_KEY` */
export const cartMarkedPaid = (cart?: Pick<Cart, 'metadata'> | null): string | undefined => {
  const value = cart?.metadata?.[PAID_CART_KEY]

  return typeof value === 'string' && value ? value : undefined
}

// One copy for the page, filled once in the browser. The server never fills it, so it stays empty there
const carts = ref<PaidCarts>({})
const released = ref<string[]>([])
/** The carts this page already wrote the metadata of, see `markCart` */
const written = new Set<string>()
let listening = false

/**
 * The paid carts of this browser. `load()` reads them, from `onMounted` so the page hydrates as the server rendered it,
 * and follows what other tabs write. Call it in a component's setup: `markCart` needs the app
 */
export const usePaidCarts = () => {
  const cartStore = useCart()
  const medusa = useMedusa()

  const load = () => {
    if (!import.meta.client) return

    carts.value = readStorage()
    released.value = readReleased()

    if (listening) return

    listening = true
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === STORAGE_KEY) carts.value = readStorage()
      if (event.key === null || event.key === RELEASED_KEY) released.value = readReleased()
    })
  }

  /** Whether an order was opened for the cart in this browser: it's completed, and never recorded as paid again */
  const isReleased = (cartId?: string | null) => !!cartId && released.value.includes(cartId)

  /**
   * The record of a cart: this browser's, else its metadata's, see `PAID_CART_KEY`, or `undefined` when neither says
   * it's paid, or once its order was opened here
   */
  const get = (cartId?: string | null, cart?: Pick<Cart, 'metadata'> | null): PaidCart | undefined => {
    if (!cartId || isReleased(cartId)) return undefined

    const marked = cartMarkedPaid(cart)

    return carts.value[cartId] ?? (marked ? { provider: marked, at: 0 } : undefined)
  }

  /**
   * Records that the cart's payment went through, with the provider that took it, and `wallet` for a wallet payment's
   * own cart. A cart recorded already keeps what its record said. Not for a cart already released
   */
  const mark = (cartId: string, provider: string, options: { wallet?: boolean } = {}) => {
    if (!import.meta.client) return

    released.value = readReleased()

    if (isReleased(cartId)) return

    const stored = readStorage()
    const next = { ...stored, [cartId]: { ...stored[cartId], ...(options.wallet ? { wallet: true } : {}), provider, at: Date.now() } }
    const kept = Object.entries(next).sort(([, a], [, b]) => b.at - a.at).slice(0, LIMIT)

    carts.value = Object.fromEntries(kept)
    write(STORAGE_KEY, carts.value, !kept.length)
  }

  /** The product page's wallet stops showing the record of a wallet payment's cart, which stays recorded, see `wallet` */
  const dismiss = (cartId: string) => {
    const stored = readStorage()

    if (!import.meta.client || !stored[cartId]) return

    carts.value = { ...stored, [cartId]: { ...stored[cartId], dismissed: true } }
    write(STORAGE_KEY, carts.value, false)
  }

  /** Forgets a cart once its order is opened: the order holds the payment, and the cart is never recorded again */
  const release = (cartId: string) => {
    if (!import.meta.client) return

    const rest = Object.fromEntries(Object.entries(readStorage()).filter(([id]) => id !== cartId))

    carts.value = rest
    write(STORAGE_KEY, rest, !Object.keys(rest).length)

    released.value = [cartId, ...readReleased().filter(id => id !== cartId)].slice(0, LIMIT)
    write(RELEASED_KEY, released.value, false)
  }

  /**
   * Writes the record in the cart's metadata, once checkout shows the cart paid without an order, see `PAID_CART_KEY`.
   * The visitor's cart through the cart store, so the page keeps the cart Medusa answers with; another, like a return
   * route's, directly. Best effort: a failure, like a cart completed meanwhile, changes nothing on the page
   */
  const markCart = async (cartId: string, provider: string, cart?: Pick<Cart, 'metadata'> | null) => {
    if (!import.meta.client || written.has(cartId) || isReleased(cartId) || cartMarkedPaid(cart)) return

    written.add(cartId)

    const metadata = { [PAID_CART_KEY]: provider }

    try {
      if (cartStore.cart.value?.id === cartId) {
        await cartStore.change((current, fields) => medusa.store.cart.update(current.id, { metadata }, { fields }).then(({ cart }) => cart as Cart))
      } else {
        await medusa.store.cart.update(cartId, { metadata }, { fields: 'id' })
      }
    } catch {
      // The local record still holds in this browser
    }
  }

  /** The latest wallet payment's cart recorded without an order, unless the shopper started a new order since */
  const walletCart = computed(() => Object.entries(carts.value)
    .filter(([id, record]) => record.wallet && !record.dismissed && !isReleased(id))
    .sort(([, a], [, b]) => b.at - a.at)[0]?.[0])

  return { load, get, mark, dismiss, release, isReleased, markCart, walletCart }
}
