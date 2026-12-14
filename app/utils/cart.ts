import type { NuxtApp } from '#app'
import type { Cart, CartFailure, CartLine } from '#shared/cart'
import type { Market } from '#shared/types/market'
import type { HttpTypes } from '@medusajs/types'

import {
  addPromotionCode,
  CART_COOKIE,
  CART_FIELDS,
  CART_NOTE_KEY,
  CHECKOUT_CART_FIELDS,
  cartCookieOptions,
  cartFailure,
  cartLine,
  cartLines,
  cartNote,
  cartPromotions,
  cleanCode,
  cleanNote,
  DISCOUNT_CODE_COOKIE,
  discountCookieOptions,
  findPromotion,
  isCartId,
  isUnknownCode,
  promotionOutcome,
  quotedCode
} from '#shared/cart'

/** The cart as Medusa last answered, kept in the page's payload so the browser starts from what the server rendered */
export interface CartState {
  /**
   * Whether the cart has been read. The server render reads it on the pages it renders for each visitor. A cached page,
   * or a cart the server couldn't read, is read in the browser once the page has hydrated, see `app/plugins/cart.ts`
   */
  ready: boolean
  /** Read with `CART_FIELDS`, or `CHECKOUT_CART_FIELDS` on a checkout page. `null` when the visitor has no cart */
  cart: Cart | null
  /** Whether `cart` was read with `CHECKOUT_CART_FIELDS`, see `useCart().enter` */
  checkout?: boolean
  /**
   * The id of the visitor's cart when it was found completed, and forgotten for that, like after an order placed in
   * another tab, or one placed while its answer got lost. Checkout opens the order it became, see `useCart().completed`
   */
  completed?: string
  /**
   * The id of the visitor's cart while it is held back from a signed-in customer: its customer is someone else, a guest
   * or another account, and `useCart().claim` hasn't settled which yet. Nothing else of it is kept here, so the page,
   * its payload and the agent tools show an empty cart meanwhile
   */
  held?: string
}

export const useCartState = () => useState<CartState>('cart', () => ({ ready: false, cart: null }))

/** What a line shows of a product while it is being added, before Medusa answers: the product page knows all of it */
export interface CartLinePreview {
  handle?: string
  title: string
  variantTitle?: string
  thumbnail?: string
  unitPrice?: ProductPrice
}

/** A line as the drawer and the cart page show it, with the changes the shopper made that Medusa hasn't answered yet */
export interface CartLineState extends CartLine {
  /** A change to this line is on its way: its quantity is the one asked for, its amount still the cart's */
  pending: boolean
}

/** How an add or a change ended. A failure's message is already on the line, see `useCart().lineError` */
export type CartResult = { ok: true } | { ok: false, failure: CartFailure, message: string }

/** A failed cart request that a caller of `change` can inspect, see `cartFailure` */
export class CartError extends Error {
  override name = 'CartError'

  constructor(readonly failure: CartFailure, options?: ErrorOptions) {
    super(`The cart request failed: ${failure}`, options)
  }
}

/** A message about the whole cart rather than one line, see `useCart().notice` */
export interface CartNotice {
  /**
   * - `load`: the cart couldn't be read, like with the backend down
   * - `move`: the cart couldn't follow the visitor to another market
   * - `removed`: lines without a price in the new market were removed when the cart moved to it, or on checkout, the
   *   move removed the shipping address or the shipping method the shopper had set, see `moveRaw`
   * - `other`: the cart in the browser belonged to another account, so it was set aside for the signed-in customer, see
   *   `useCart().claim`
   */
  kind: 'load' | 'move' | 'removed' | 'other'
  message: string
}

/** What the alert above the lines shows: the notice, and failures on variants no line shows, see `useCart().alert` */
export interface CartAlert {
  title: string
  description?: string
}

/**
 * What the discount code field says about a code, see `useCart().codeMessage`:
 * - `applied`: Medusa kept it, it takes something off the cart
 * - `already`: the cart already has it, as a code or as an automatic promotion
 * - `invalid`: no promotion has it
 * - `inapplicable`: Medusa accepted it but it takes nothing off the cart, so it isn't on the cart, see
 *   `promotionOutcome`
 * - `waiting`: on checkout, a code Medusa accepted but that takes nothing off while the cart has no shipping method,
 *   like a free shipping code typed before choosing one. Checkout applies it again once there is one, see
 *   `useCheckout().keepShippingCodes`
 * - `unapplied`: on checkout, codes `waiting` said would apply once a shipping option was chosen, that still take
 *   nothing off once it is. `code` lists them
 * - `dropped`: codes the cart had, that Medusa left out after a change since they no longer take anything off, like
 *   a minimum no longer met or a currency the new market doesn't use. `code` lists them
 * - `error`: the request failed, like with the backend down
 */
export interface CartCodeMessage {
  kind: 'applied' | 'already' | 'invalid' | 'inapplicable' | 'waiting' | 'unapplied' | 'dropped' | 'error'
  code: string
  /** How many codes `code` lists */
  count: number
  /** Counts up, so the same message twice is read twice */
  id: number
}

/** How applying a code ended, see `useCart().applyCode` */
export type CartCodeResult = Omit<CartCodeMessage, 'id' | 'count'> & { message: string }

/** A sentence for screen readers once a change has settled, see `useCart().announcement` */
export interface CartAnnouncement {
  message: string
  /** Counts up, so the same sentence twice is read twice */
  id: number
}

/** A variant being added, shown before Medusa answers: adds to the line's quantity */
interface CartAdd {
  id: number
  kind: 'add'
  variantId: string
  quantity: number
  preview: CartLinePreview
}

/** A quantity asked for a line: replaces what came before it, 0 removes the line */
interface CartSet {
  id: number
  kind: 'set'
  variantId: string
  lineId: string
  quantity: number
  /** The line's title, for the announcement once it's removed */
  label: string
  /** Sent: a quantity asked for after this goes in a change of its own */
  sent: boolean
}

/**
 * A change the shopper made that Medusa hasn't answered yet. The lines show them over the cart in the order they were
 * made, so a line always shows the quantity the shopper last saw, and the last one sent is that quantity
 */
type CartChange = CartAdd | CartSet

/** How long the cart may take to load in the browser, in seconds */
const CART_TIMEOUT = 10

/** How long a transfer of the cart to the signed-in customer may take, and the read before it, in seconds, see `claim` */
const CLAIM_TIMEOUT = 5

/** How long signing in waits for that transfer, in seconds: past that the next page opens, and the transfer goes on */
const CLAIM_WAIT = 3

/** How long after a transfer that got no answer the next one waits, in seconds, unless on entering checkout */
const CLAIM_RETRY = 10

/**
 * Whether Medusa refused a transfer for good, like with a 400 for a cart it can't hand over, rather than failing to
 * answer it: no answer in time, a lost connection, a lock it couldn't get, too many requests or a 5xx are tried again
 */
const refusedForGood = (error: unknown): boolean => {
  const status = (error as { status?: unknown } | undefined)?.status

  return typeof status === 'number' && status >= 400 && status < 500 && ![401, 408, 409, 429].includes(status)
}

/**
 * The cart of the visitor: a Medusa cart whose id is in the cart cookie, see `CART_COOKIE`. Created once per app by
 * `app/plugins/cart.ts`, and read with `useCart()`.
 *
 * Every change goes through one queue, so requests on the cart run one after the other: Medusa locks a cart while it
 * changes it, and answers in the order they were sent. The page shows each change at once, and Medusa's answer then
 * replaces it:
 * - Changing a line's quantity, many times in a row, sends the last quantity asked for once the request before it has
 *   answered. Removing a line is a quantity of 0
 * - A failure puts the line back to what the cart holds, with a message on it
 * - The cart Medusa answers with is the one kept, whatever the page showed. A cart changed in another tab is read again
 *   when this tab comes back to the front
 */
export const createCartStore = (nuxtApp: NuxtApp) => {
  const state = useCartState()
  const { store } = useAppConfig()
  const medusa = nuxtApp.$medusa
  const t = nuxtApp.$i18n.t

  const market = (): Market => resolveMarket(nuxtApp.$i18n.locale.value, store.locales)

  /**
   * Whether the page shown, or the one being opened, is a checkout page. The route is resolved before the plugins run,
   * so the server render of a checkout page starts with it, and a navigation sets it before the page loads, see `enter`
   */
  const onCheckout = ref(!!nuxtApp.$router.currentRoute.value.meta.checkout)

  /**
   * The fields every cart request asks for: `CART_FIELDS`, and on a checkout page `CHECKOUT_CART_FIELDS`, with the
   * email, the addresses and the payment collection, which no other page reads
   */
  const fields = () => onCheckout.value ? CHECKOUT_CART_FIELDS : CART_FIELDS

  /** The changes on their way, in the order the shopper made them, see `CartChange` */
  const changes = shallowRef<CartChange[]>([])
  /** What each queued quantity change resolves with: the clicks it gathered get the same answer */
  const settling = new Map<number, Promise<CartResult>>()
  let lastChange = 0
  /**
   * The message of the last failure on each variant's line: a line still being added has no id yet. The last request
   * on the variant to settle decides: a failure sets it, a success removes it
   */
  const errors = reactive(new Map<string, string>())
  /** A message about the whole cart, like a cart that couldn't be loaded */
  const notice = ref<CartNotice>()
  const announcement = ref<CartAnnouncement>()
  /** The requests queued or running */
  const pending = ref(0)
  /** What the discount code field says, the same in the drawer and on the cart page */
  const codeMessage = ref<CartCodeMessage>()
  /** Codes the shopper is removing: Medusa leaving them out is no news */
  const removing = new Set<string>()

  // The cookie, read again before each use: another tab may have created a cart, or finished checkout, since
  const readCookie = (): string | null => {
    const cartId = readBrowserCookie(CART_COOKIE)

    return isCartId(cartId) ? cartId : null
  }

  const writeCookie = (cartId: string | null) => {
    if (import.meta.server) return

    writeBrowserCookie(CART_COOKIE, cartId, cartCookieOptions(cartId, location.protocol === 'https:'))
  }

  /** The customer the token cookie names, if any, read again at each use: another tab may sign in or out */
  const tokenCustomer = (): string | undefined => readCustomerToken(readBrowserCookie(CUSTOMER_TOKEN_COOKIE))?.customerId

  /** The signed-in customer, whose token hasn't expired */
  const signedInCustomer = (): string | undefined => {
    const token = readBrowserCookie(CUSTOMER_TOKEN_COOKIE)

    return isCustomerToken(token) ? readCustomerToken(token)?.customerId : undefined
  }

  /**
   * Whether a cart can be shown to the visitor: nobody is signed in, or it has no customer, or it's the signed-in
   * customer's. Any other cart is held back until `claim` settles whose it is, see `CartState.held`
   */
  const showable = (cart: Cart) => {
    const customer = signedInCustomer()

    return !customer || !cart.customer?.id || cart.customer.id === customer
  }

  /**
   * The cookies when the request running now started, see `overtaken`. `cartId` then follows what the request itself
   * writes to the cookie, see `own`
   */
  let started: { cartId: string | null, customer: string | undefined } | undefined

  /**
   * For a cookie the request running now writes itself, like forgetting a cart it found gone before creating another
   * one: its own change doesn't make its answer `overtaken`. Not for `abandon` and the exported `forget`, which drop the
   * cart from outside the request
   */
  const own = (cartId: string | null) => {
    if (started) started.cartId = cartId
  }

  // One request at a time, in order. A task never rejects the queue: its own caller gets its failure
  let queue: Promise<unknown> = Promise.resolve()

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    pending.value++

    const run = queue.then(async () => {
      started = import.meta.server ? undefined : { cartId: readCookie(), customer: tokenCustomer() }

      try {
        return await task()
      } finally {
        started = undefined
      }
    })

    queue = run.catch(() => {})

    return run.finally(() => pending.value--)
  }

  const setNotice = (kind?: CartNotice['kind'], message?: string) => {
    notice.value = kind && message ? { kind, message } : undefined
  }

  const updateChanges = (id: number, update?: Partial<CartChange>) => {
    changes.value = update
      ? changes.value.map(change => change.id === id ? { ...change, ...update } as CartChange : change)
      : changes.value.filter(change => change.id !== id)
  }

  const setCodeMessage = (kind: CartCodeMessage['kind'], codes: string[]): void => {
    codeMessage.value = { kind, code: codes.map(quotedCode).join(', '), count: codes.length, id: (codeMessage.value?.id ?? 0) + 1 }
  }

  /**
   * Says which codes of the cart `before` Medusa left out of `after`. Medusa applies the cart's promotions again on
   * every change, like a quantity, the market or checkout's shipping, and leaves out a code that no longer takes
   * anything off, without a word. It doesn't come back by itself, the shopper enters it again
   */
  const noteDropped = (before: Cart | null | undefined, after: Cart): void => {
    if (!before || before.id !== after.id) return

    const kept = new Set(cartPromotions(after).map(promotion => promotion.code))
    const dropped = cartPromotions(before)
      .filter(promotion => !promotion.automatic && !kept.has(promotion.code) && !removing.has(promotion.code))
      .map(promotion => promotion.code)

    if (dropped.length) setCodeMessage('dropped', dropped)
  }

  /**
   * The carts dropped on sign-out, or for belonging to another account, see `abandon`: a request on its way then, like
   * a transfer or a read, doesn't bring them back when it answers
   */
  const abandoned = new Set<string>()
  /** A transfer on its way, which a second caller waits for, see `claim`, and when it started */
  let claiming: Promise<void> | undefined
  let claimingSince = 0

  /** The cart held back from the signed-in customer, see `CartState.held`: only in this page's memory, never shown */
  let heldCart: Cart | undefined

  /** Holds a cart back from the signed-in customer: the page shows an empty cart meanwhile, and the cookie stays */
  const hold = (cart: Cart) => {
    heldCart = cart
    state.value = { ready: true, cart: null, held: cart.id }
  }

  /**
   * Whether the visitor's cart was dropped somewhere since the request running now started, like by a sign-out in
   * another tab: the cookie no longer holds the cart the answer is for, nor the one it held then or the request itself
   * last wrote, see `own`, or the customer whose token was there is gone. The answer is then not kept, see `leave`
   */
  const overtaken = (cartId: string): boolean => {
    if (!started) return false

    const now = readCookie()

    return (now !== cartId && now !== started.cartId) || (!!started.customer && tokenCustomer() !== started.customer)
  }

  /**
   * For an answer `overtaken`: the page shows what the cookie now holds, an empty cart after a sign-out, without a
   * word about the request. The cookie isn't written
   */
  const leave = () => {
    heldCart = undefined
    state.value = { ready: true, cart: null }

    // Another cart, like one created in another tab since: read after the requests already queued
    if (readCookie()) void refresh()
  }

  /**
   * Keeps the cart Medusa answered with, and the cookie for another 30 days. Every answer goes through here: one for a
   * cart dropped since it was asked, here or in another tab, isn't kept, and one for a cart that isn't the signed-in
   * customer's is held back, see `hold`
   */
  const commit = (cart: Cart) => {
    if (abandoned.has(cart.id)) return
    if (overtaken(cart.id)) return leave()
    if (cart.completed_at) {
      forget(cart.id)

      return own(null)
    }

    if (!showable(cart)) return hold(cart)

    heldCart = undefined
    state.value = { ready: true, cart, checkout: onCheckout.value }
    writeCookie(cart.id)
    own(cart.id)

    if (notice.value?.kind === 'other') setNotice()
  }

  /**
   * Drops the cart: removes the cookie, so the next add creates a new cart in the page's market. For a cart that no
   * longer exists or is already completed, and for checkout once the order is placed. `completed` is the id of a cart
   * dropped for being completed, see `CartState`
   */
  const forget = (completed?: string) => {
    heldCart = undefined
    state.value = completed ? { ready: true, cart: null, completed } : { ready: true, cart: null }
    writeCookie(null)
  }

  /** The carts `fetchCart` found completed */
  const completedCarts = new Set<string>()

  /** Drops a cart `fetchCart` found gone: completed, it's said, see `CartState` */
  const forgetGone = (cartId: string) => {
    if (abandoned.has(cartId)) return
    if (overtaken(cartId)) return leave()

    forget(completedCarts.has(cartId) ? cartId : undefined)
    own(null)
  }

  /**
   * Drops the cart at once, without waiting for the requests on their way: what they answer for it isn't kept. For
   * signing out, see `useCustomerSession().signOut`
   */
  const abandon = () => {
    const cartId = state.value.cart?.id ?? state.value.held ?? readCookie()

    if (cartId) abandoned.add(cartId)
    forget()
    claiming = undefined
  }

  /** The cart with that id, or `null` when it no longer exists or is already completed */
  const fetchCart = async (cartId: string, seconds = CART_TIMEOUT): Promise<Cart | null> => {
    try {
      const { cart } = await withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${cartId}`, {
        query: { fields: fields() },
        signal
      }), seconds)

      if (cart.completed_at) completedCarts.add(cart.id)

      return cart.completed_at ? null : cart
    } catch (error) {
      if (cartFailure(error) === 'missing') return null

      throw error
    }
  }

  /** Whether the cart is in another region or language than the page's market, see `move` */
  const misplaced = (cart: Cart, target = market()) => !!target.regionId
    && (cart.region_id !== target.regionId || (!!target.storeLocale && cart.locale !== target.storeLocale))

  /**
   * Moves the cart to a market's region and language: `POST /store/carts/:id` with `region_id` and `locale`, and no
   * address. Medusa then prices every line again in the new currency, translates the lines, sets the shipping address
   * to the region's only country or removes it, and drops shipping methods the region doesn't offer.
   *
   * A line without a price in the new region would make Medusa refuse the whole move, so those lines are removed first
   * and named in a notice, like an address or a shipping method the move removed on checkout. Medusa also keeps a line's price before a sale (`compare_at_unit_price`) in the old
   * currency, and only sets it again when the line changes, so the lines that have one are saved again with their own
   * quantity
   */
  const moveRaw = async (current: Cart, target: Market): Promise<Cart> => {
    let cart = current
    const removed: string[] = []
    const items = cart.items ?? []
    const variantIds = [...new Set(items.flatMap(item => item.variant_id ?? []))]

    if (variantIds.length) {
      const { variants } = await nuxtApp.$catalog.client.fetch<HttpTypes.StoreProductVariantListResponse>('/store/product-variants', {
        query: {
          id: variantIds,
          region_id: target.regionId,
          country_code: target.countryCode,
          fields: 'id,calculated_price.calculated_amount',
          limit: variantIds.length
        }
      })

      const priced = new Set(variants.filter(variant => typeof variant.calculated_price?.calculated_amount === 'number').map(variant => variant.id))
      const unpriced = items.filter(item => !item.variant_id || !priced.has(item.variant_id))

      for (const item of unpriced) {
        cart = (await medusa.store.cart.deleteLineItem(cart.id, item.id, { fields: fields() })).parent!
      }

      if (unpriced.length) {
        removed.push(t('cart.notices.removed', { items: unpriced.map(item => item.product_title ?? item.title).join(', ') }, unpriced.length))
      }
    }

    cart = (await medusa.store.cart.update(cart.id, {
      region_id: target.regionId,
      ...(target.storeLocale ? { locale: target.storeLocale } : {})
    }, { fields: fields() })).cart

    // On checkout the shopper may have set them already, and gets back to the first step that needs them again
    const addressGone = !!current.shipping_address?.address_1 && !cart.shipping_address?.address_1
    const shippingGone = !!current.shipping_methods?.length && !cart.shipping_methods?.length

    if (onCheckout.value && (addressGone || shippingGone)) removed.push(t(addressGone ? 'cart.notices.address' : 'cart.notices.shipping'))
    if (removed.length) setNotice('removed', removed.join(' '))

    for (const item of cart.items ?? []) {
      if (item.compare_at_unit_price == null) continue

      try {
        cart = (await medusa.store.cart.updateLineItem(cart.id, item.id, { quantity: item.quantity }, { fields: fields() })).cart
      } catch {
        // The price before the sale stays as it was, the line and the move are fine
      }
    }

    return cart
  }

  /**
   * Reads the cart of the cookie, moves it to the page's market if it's in another one, and keeps it. A cart that no
   * longer exists or is already completed is forgotten. When the backend can't be reached, the cart stays unknown and
   * the drawer says so; the cookie is kept, so the next try finds the cart again
   */
  const loadRaw = async (): Promise<Cart | null> => {
    const cartId = readCookie()

    // Without a backend the cookie stays, for the carts to come back once the backend does
    if (!hasBackend(nuxtApp)) {
      state.value = { ready: true, cart: null }

      return null
    }

    // A completed cart already forgotten stays said
    if (!cartId) {
      forget(state.value.cart ? undefined : state.value.completed)

      return null
    }

    let cart: Cart | null

    try {
      cart = await fetchCart(cartId)
    } catch (error) {
      // What the page already shows stays, a first read shows the notice over an empty cart
      state.value = { ...state.value, ready: true }
      setNotice('load', t('cart.notices.load'))

      throw error
    }

    if (notice.value?.kind === 'load') setNotice()

    if (!cart) {
      forgetGone(cartId)

      return null
    }

    // A cart that isn't the signed-in customer's is held back as it is, see `commit`
    if (!showable(cart)) {
      commit(cart)

      return null
    }

    if (misplaced(cart)) {
      try {
        const moved = await moveRaw(cart, market())

        noteDropped(cart, moved)
        cart = moved
      } catch {
        setNotice('move', t('cart.notices.move'))
      }
    }

    commit(cart)

    // `null` when the answer wasn't kept, see `commit`
    return state.value.cart
  }

  /**
   * The cart to change: the one already read, unless the cookie now names another one, like a cart created in another
   * tab, or none. `null` when the visitor has no cart. Rejects when the backend can't be reached, so a cart that only
   * failed to load is never replaced. `null` too for a cart held back from the signed-in customer, see `CartState.held`:
   * an add then starts a new cart rather than write into it
   */
  const current = async (): Promise<Cart | null> => {
    const cartId = readCookie()

    if (state.value.ready && cartId && state.value.held === cartId) return null
    if (state.value.ready && (state.value.cart?.id ?? null) === cartId) return state.value.cart

    return loadRaw()
  }

  /** The message for a failed request on a variant's line, kept on that line */
  const describe = async (failure: CartFailure, variantId: string) => {
    if (failure === 'price') return t('cart.errors.unavailable')
    if (failure !== 'stock') return t('cart.error')

    // Medusa doesn't say how many are left, the variant's stock in the store's sales channel does
    const left = await nuxtApp.$catalog.client.fetch<HttpTypes.StoreProductVariantResponse>(`/store/product-variants/${variantId}`, {
      query: { fields: 'id,inventory_quantity,manage_inventory,allow_backorder' }
    }).then(({ variant }) => variant.inventory_quantity, () => undefined)

    if (typeof left !== 'number') return t('cart.errors.stock')

    return left > 0 ? t('cart.errors.left', { count: left }, left) : t('cart.errors.soldOut')
  }

  const fail = async (error: unknown, variantId: string): Promise<CartResult> => {
    const failure = cartFailure(error)
    const message = await describe(failure, variantId)

    errors.set(variantId, message)

    return { ok: false, failure, message }
  }

  /** Adds to the cart, or to a new cart in the page's market when there's none, or when it no longer exists */
  const addRaw = async (variantId: string, quantity: number): Promise<Cart> => {
    const cart = await current()

    if (cart) {
      try {
        return (await medusa.store.cart.createLineItem(cart.id, { variant_id: variantId, quantity }, { fields: fields() })).cart
      } catch (error) {
        const failure = cartFailure(error)

        // A 404 can also be a variant that no longer exists: the cart decides
        if ((failure !== 'missing' && failure !== 'completed') || await fetchCart(cart.id)) throw error

        forgetGone(cart.id)
      }
    }

    const target = market()
    const { cart: created } = await medusa.store.cart.create({
      region_id: target.regionId,
      ...(target.storeLocale ? { locale: target.storeLocale } : {}),
      items: [{ variant_id: variantId, quantity }]
    }, { fields: fields() })

    return created
  }

  /** A line's title and options, as screen readers hear it */
  const label = (line: Pick<CartLine, 'title' | 'variantTitle'>) => [line.title, line.variantTitle].filter(Boolean).join(', ')

  /**
   * Tells screen readers how a change on a variant ended, once no other change on it is on its way: one sentence for
   * a series of quick clicks. A failure on a variant without a line is in the alert, which is read on its own
   */
  const announce = (variantId: string, removed: string, result: CartResult) => {
    // Nor for a change dropped with the cart, like by signing out while it was on its way
    if (!state.value.cart || changes.value.some(change => change.variantId === variantId)) return

    const line = lines.value.find(line => line.variantId === variantId)
    let message: string | undefined

    if (!result.ok) message = line && t('cart.announce.error', { item: label(line), message: result.message })
    else message = line ? t('cart.announce.quantity', { item: label(line), quantity: line.quantity }) : t('cart.announce.removed', { item: removed })

    if (message) announcement.value = { message, id: (announcement.value?.id ?? 0) + 1 }
  }

  /**
   * Adds a variant. Its line shows at once, from `preview` when the cart doesn't hold the variant yet. Resolves once
   * Medusa has answered, with the failure's message on the line when it refused, like for more than the stock
   */
  const add = (variantId: string, quantity: number, preview: CartLinePreview): Promise<CartResult> => {
    const id = ++lastChange

    changes.value = [...changes.value, { id, kind: 'add', variantId, quantity, preview }]
    errors.delete(variantId)

    return enqueue(async (): Promise<CartResult> => {
      let result: CartResult

      try {
        if (!hasBackend(nuxtApp)) throw new Error('No backend')

        const before = state.value.cart
        const added = await addRaw(variantId, quantity)

        noteDropped(before, added)
        commit(added)
        updateChanges(id)
        errors.delete(variantId)
        result = { ok: true }
      } catch (error) {
        updateChanges(id)
        result = await fail(error, variantId)
      }

      announce(variantId, label(preview), result)

      return result
    }).then((result) => {
      // A discount link's code waits for the cart to hold something
      if (result.ok) void applyPendingCode()

      return result
    })
  }

  // Sends a quantity change: the quantity last asked for until it was sent
  const sendQuantity = async (id: number): Promise<CartResult> => {
    updateChanges(id, { sent: true })

    const change = changes.value.find(change => change.id === id) as CartSet
    const { variantId, lineId, quantity } = change
    const cartId = state.value.cart?.id
    const line = state.value.cart?.items?.find(item => item.id === lineId)
    let result: CartResult = { ok: true }

    try {
      // Nothing to send when the line is gone since, like removed in another tab, or already at that quantity
      if (cartId && line && line.quantity !== quantity) {
        const cart = quantity === 0
          ? (await medusa.store.cart.deleteLineItem(cartId, lineId, { fields: fields() })).parent!
          : (await medusa.store.cart.updateLineItem(cartId, lineId, { quantity }, { fields: fields() })).cart

        noteDropped(state.value.cart, cart)
        commit(cart)
      }

      errors.delete(variantId)
    } catch (error) {
      updateChanges(id)

      const failure = cartFailure(error)

      // The cart no longer exists, or another tab removed the line: what the cart now holds is the answer
      if (failure === 'missing' || failure === 'completed') {
        const cart = await fetchCart(cartId!).catch(() => undefined)

        if (cart === null) forgetGone(cartId!)
        else if (cart && !cart.items?.some(item => item.id === lineId)) commit(cart)
        else result = await fail(error, variantId)
      } else {
        result = await fail(error, variantId)
      }
    } finally {
      updateChanges(id)
      settling.delete(id)
    }

    announce(variantId, change.label, result)

    return result
  }

  /**
   * Sets a line's quantity, as the shopper sees it: with the changes still on their way. Quick changes in a row join the
   * one not sent yet, so only the last quantity is sent once the request before it has answered
   */
  const setQuantity = (lineId: string, quantity: number): Promise<CartResult> => {
    const item = state.value.cart?.items?.find(item => item.id === lineId)

    if (!item) return Promise.resolve({ ok: true })

    const line = cartLine(item, state.value.cart!.currency_code)
    const variantId = line.variantId
    const asked = Math.max(0, Math.floor(quantity))
    const last = changes.value.findLast(change => change.variantId === variantId)

    errors.delete(variantId)

    if (last?.kind === 'set' && last.lineId === lineId && !last.sent) {
      updateChanges(last.id, { quantity: asked })

      return settling.get(last.id)!
    }

    const id = ++lastChange

    changes.value = [...changes.value, { id, kind: 'set', variantId, lineId, quantity: asked, label: label(line), sent: false }]

    const settled = enqueue(() => sendQuantity(id))

    settling.set(id, settled)

    return settled
  }

  /** Removes a line */
  const remove = (lineId: string) => setQuantity(lineId, 0)

  /** Reads the cart again, after the changes already queued */
  const refresh = () => enqueue(() => loadRaw().catch(() => null))

  /** Resolves once the changes already queued have answered, like before placing the order */
  const settle = () => enqueue(async () => {})

  /**
   * Before a page opens in the browser. A checkout page needs the cart read with `CHECKOUT_CART_FIELDS`: a cart read on
   * another page, like the one the shopper comes from, is read again first, so checkout starts from its email, its
   * addresses and its shipping method
   */
  const enter = async (route: { meta: { checkout?: boolean } }) => {
    onCheckout.value = !!route.meta.checkout

    if (onCheckout.value && state.value.ready && state.value.cart && !state.value.checkout) await refresh()
  }

  /** Moves the cart to a market, see `moveRaw`. The page's market is the one a cart is read in, so this is rarely needed */
  const move = (target: Market) => enqueue(async () => {
    const cart = await current().catch(() => null)

    if (!cart || !misplaced(cart, target)) return cart

    try {
      const moved = await moveRaw(cart, target)

      noteDropped(cart, moved)
      commit(moved)

      return moved
    } catch {
      setNotice('move', t('cart.notices.move'))

      return cart
    }
  })

  /** Runs a request that changes `cart`, inside the queue, and keeps the cart it answers with, see `change` */
  const changeRaw = async <T extends Cart>(cart: Cart, request: (cart: Cart, fields: string) => Promise<T>): Promise<T> => {
    try {
      const changed = await request(cart, fields())

      noteDropped(cart, changed)
      commit(changed)

      return changed
    } catch (error) {
      const failure = cartFailure(error)
      // Some routes, like the promotions', answer a cart that no longer exists with a 500. A request that got no answer
      // in time says nothing about the cart
      const status = (error as { status?: unknown } | undefined)?.status
      const unexplained = failure === 'error' && !(error instanceof TimeoutError) && (typeof status !== 'number' || status >= 500)

      if ((failure === 'missing' || failure === 'completed' || unexplained) && await fetchCart(cart.id).catch(() => cart) === null) {
        forgetGone(cart.id)

        throw new CartError('missing', { cause: error })
      }

      throw error
    }
  }

  /**
   * Runs a request that changes the cart, after the ones already queued, and keeps the cart it answers with. For the
   * steps that later build on the cart, like discount codes, the note or checkout:
   *
   * ```ts
   * await useCart().change((cart, fields) => medusa.store.cart.update(cart.id, { email }, { fields }).then(({ cart }) => cart))
   * ```
   *
   * `fields` is `CART_FIELDS`, or `CHECKOUT_CART_FIELDS` on a checkout page, which the request must ask for. It
   * rejects with Medusa's error. When the cart no longer exists or is already completed, it is forgotten and the call
   * rejects with a `CartError` of `missing`, also when the visitor has no cart. A code the change made Medusa leave out is said in the discount field, see `codeMessage`
   */
  const change = <T extends Cart>(request: (cart: Cart, fields: string) => Promise<T>): Promise<T> => enqueue(async () => {
    const cart = await current()

    if (!cart) throw new CartError('missing')

    return changeRaw(cart, request)
  })

  /** `<cart id>:<customer id>` of the transfers Medusa refused, which aren't sent again */
  const refused = new Set<string>()
  /** When the next transfer may go, after one that got no answer, in ms */
  let retryAt = 0

  /** The signed-in customer's id, from the token */
  const customerId = async () => {
    const token = await medusa.client.getToken()

    return isCustomerToken(token) ? readCustomerToken(token)?.customerId : undefined
  }

  /**
   * Whether the cart belongs to a customer with an account, rather than to a guest customer, the one Medusa creates for
   * the email typed at checkout. Medusa gives `has_account` only with the whole customer, email, names and phone: they
   * are used here and dropped, never kept with the cart
   */
  const belongsToAccount = async (cartId: string): Promise<boolean> => {
    const { cart } = await withTimeout(signal => medusa.client.fetch<{ cart: { customer?: { has_account?: boolean } | null } }>(`/store/carts/${cartId}`, {
      query: { fields: 'id,*customer' },
      signal
    }), CLAIM_TIMEOUT)

    return !!cart.customer?.has_account
  }

  const transfer = (cart: Cart, fields: string) => withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${cart.id}/customer`, {
    method: 'POST',
    query: { fields },
    signal
  }), CLAIM_TIMEOUT).then(({ cart }) => cart as Cart)

  const claimRaw = async (again: boolean): Promise<void> => {
    const customer = await customerId()
    const cartId = readCookie()

    // Nothing to claim without a customer, or without a cart: a cart created signed in is already the customer's. Nor
    // a cart already theirs, or one Medusa refused to them. Right after a transfer that got no answer, only checkout
    // tries again
    if (!customer || !hasBackend(nuxtApp) || !cartId || refused.has(`${cartId}:${customer}`)) return
    if (!again && Date.now() < retryAt) return
    if (state.value.cart?.id === cartId && state.value.cart.customer?.id === customer) return

    await enqueue(async () => {
      // Read again in the queue: the visitor may have signed out, or the cart changed, meanwhile. A held cart is read
      // here only, `current` keeps it from every other change
      const signedIn = await customerId()
      const cookie = readCookie()
      const held = !!cookie && state.value.held === cookie
      const cart = held ? heldCart?.id === cookie ? heldCart : await fetchCart(cookie).catch(() => undefined) : await current().catch(() => undefined)

      if (held && cart === null) return forgetGone(cookie)
      if (!signedIn || !cart) {
        // A held cart that couldn't be read stays held, and is read again on the next try
        if (held && cart === undefined) retryAt = Date.now() + CLAIM_RETRY * 1000

        return
      }

      const owner = cart.customer?.id
      const key = `${cart.id}:${signedIn}`

      // Theirs already, like a cart held under another sign-in: it shows
      if (owner === signedIn) {
        if (held) commit(cart)

        return
      }

      if (refused.has(key)) return

      // A cart with someone else as its customer, a guest or another account, isn't shown to this customer until it's
      // theirs: its email and addresses are someone else's until then
      if (owner && !held) hold(cart)

      try {
        // A cart that belongs to another account, like one left behind by a customer whose session lapsed, holds their
        // addresses: Medusa would hand it over all the same. It is dropped, and this customer starts an empty one. Only
        // a cart that already has a customer, other than this one, is read for it
        if (owner && await belongsToAccount(cart.id)) {
          abandoned.add(cart.id)
          forget()
          own(null)
          setNotice('other', t('cart.notices.other'))

          return
        }

        await changeRaw(cart, transfer)

        retryAt = 0
      } catch (error) {
        if (isUnauthorized(error)) {
          // The token isn't valid anymore, like one signed with another secret: the visitor is signed out, quietly,
          // since nothing they asked for failed. The cart shows again as it did before signing in. A page that needs a
          // customer sends them to sign in on its own next request
          medusa.client.clearToken()
          nuxtApp.runWithContext(clearCustomerData)

          if (state.value.held === cart.id) commit(cart)
        } else if (refusedForGood(error)) {
          // Never theirs: a cart held back is dropped, one without a customer stays a guest's, which checkout completes
          refused.add(key)

          if (state.value.held === cart.id) {
            abandoned.add(cart.id)
            forget()
            own(null)
            setNotice('other', t('cart.notices.other'))
          }
        } else {
          // Anything else, like no answer in time, a lost connection or a 5xx, leaves the cart as it was: a guest's
          // without a customer, still held back with one, which fails closed. The transfer is tried again on the next
          // change of the cart or the next page, `CLAIM_RETRY` seconds later at the earliest, and on entering checkout.
          // A cart that no longer exists, or is already completed, is forgotten by `changeRaw`
          retryAt = Date.now() + CLAIM_RETRY * 1000
        }
      }
    })
  }

  /**
   * Whether the signed-in customer may start a payment for the cart, or place its order: nobody is signed in, or the
   * cart has no customer, or it's theirs. It tries once more to make it theirs, then asks Medusa, whatever the page
   * holds: a cart whose customer is someone else, or one Medusa can't tell about, is refused
   */
  const mayOrder = async (cartId: string): Promise<boolean> => {
    const customer = await customerId()

    if (!customer || !hasBackend(nuxtApp)) return true

    await claim({ again: true })

    try {
      const { cart } = await withTimeout(signal => medusa.client.fetch<{ cart: Cart }>(`/store/carts/${cartId}`, {
        query: { fields: 'id,customer.id' },
        signal
      }), CLAIM_TIMEOUT)

      return !cart.customer?.id || cart.customer.id === customer
    } catch (error) {
      // A cart that no longer exists: completing it says so
      return cartFailure(error) === 'missing'
    }
  }

  /**
   * Makes the visitor's cart the signed-in customer's, `POST /store/carts/:id/customer` with their token: on sign-in,
   * on registration, on entering checkout, and on a page, or a change of the cart, that finds a signed-in visitor with
   * a cart that isn't theirs yet, like one filled before signing in in another tab, see `app/plugins/cart.ts`. Medusa
   * then sets the cart's email to the customer's, keeps its addresses, prices the lines again for the customer, like
   * with a customer group's prices, applies the promotions again, and deletes the payment sessions when the total
   * changed. The cart it answers with is kept, so the summary and checkout follow.
   *
   * `again` tries even right after a transfer that got no answer, like on entering checkout.
   *
   * It never fails, and resolves after `CLAIM_WAIT` seconds at most, the transfer going on meanwhile: signing in never
   * waits on a slow backend. It sends nothing for a cart already the customer's. Medusa v2.23.2 also hands over a cart
   * that belongs to another account, so such a cart is dropped instead, see `belongsToAccount`; a guest's cart is
   * handed over, since the storefront can't tell who filled it. A cart with another customer is held back meanwhile,
   * see `CartState.held`, and stays held when Medusa doesn't answer. Signing out drops the cart too, see `abandon`
   */
  const claim = ({ again = false } = {}): Promise<void> => {
    const shown = state.value.cart

    // Held back at once, before anything is sent: right after signing in, the cart filled before is a guest's
    if (shown && !showable(shown)) hold(shown)

    if (!claiming) {
      const run: Promise<void> = claimRaw(again).finally(() => {
        if (claiming === run) claiming = undefined
      })

      claiming = run
      claimingSince = Date.now()
    }

    // Counted from the transfer's start: signing in and the page it opens wait for it together, not one after the other
    const left = Math.max(0, claimingSince + CLAIM_WAIT * 1000 - Date.now())

    return Promise.race([claiming, new Promise<void>(resolve => setTimeout(resolve, left))])
  }

  /** The message of a code's outcome, in the page's language */
  const describeCode = (kind: CartCodeMessage['kind'], code: string, count = 1): string => t(`cart.discount.messages.${kind}`, { code }, count)

  const codeResult = (kind: CartCodeMessage['kind'], code: string): CartCodeResult => {
    setCodeMessage(kind, [code])

    return { kind, code, message: describeCode(kind, quotedCode(code)) }
  }

  /**
   * Applies a discount code, as the shopper typed it. Medusa keeps a code only when it takes something off the cart,
   * so a code it accepts but leaves out is `inapplicable`, and is never on the cart. Either way, the outcome is in
   * `codeMessage` too
   */
  const applyCode = async (input: string): Promise<CartCodeResult> => {
    const typed = cleanCode(input)

    // Said, never sent: cut and cleaned, so a caller can't make the message show a very long or invisible string
    if (!typed) return codeResult('invalid', quotedCode(input) || '…')

    const present = findPromotion(state.value.cart, typed)

    if (present) return codeResult('already', present.code)

    // The code Medusa took, in its own letter case, and whether the cart already had it
    const taken = { code: typed, already: false }
    let cart: Cart

    try {
      cart = await change(async (current, fields) => {
        // Another tab may have applied it since
        const again = findPromotion(current, typed)

        if (again) {
          Object.assign(taken, { code: again.code, already: true })

          return current
        }

        const added = await addPromotionCode(typed, code => medusa.store.cart.addPromotions(current.id, { promo_codes: [code] }, { fields }).then(({ cart }) => cart as Cart))

        taken.code = added.code

        return added.cart
      })
    } catch (error) {
      return codeResult(isUnknownCode(error) ? 'invalid' : 'error', typed)
    }

    const outcome = promotionOutcome(cart, taken.code)

    if (taken.already || outcome === 'automatic') return codeResult('already', taken.code)
    if (outcome === 'inapplicable' && onCheckout.value && !cart.shipping_methods?.length) return codeResult('waiting', taken.code)

    return codeResult(outcome, taken.code)
  }

  /** Removes a code from the cart. An automatic promotion can't be removed: Medusa applies it again at once */
  const removeCode = async (code: string): Promise<CartResult> => {
    removing.add(code)

    try {
      await change((cart, fields) => medusa.store.cart.removePromotions(cart.id, { promo_codes: [code] }, { fields }).then(({ cart }) => cart as Cart))

      if (codeMessage.value?.code === code) codeMessage.value = undefined

      return { ok: true }
    } catch (error) {
      setCodeMessage('error', [code])

      return { ok: false, failure: cartFailure(error), message: t('cart.error') }
    } finally {
      removing.delete(code)
    }
  }

  /**
   * Saves the shopper's note under `note` in the cart's metadata, which Medusa copies to the order. Medusa merges
   * metadata, so other keys stay, and an empty string removes the key. Resolves with the note as saved, see `cleanNote`
   */
  const saveNote = async (input: string): Promise<{ ok: true, note: string } | { ok: false, message: string }> => {
    const note = cleanNote(input)

    try {
      const cart = await change((cart, fields) => medusa.store.cart.update(cart.id, { metadata: { [CART_NOTE_KEY]: note } }, { fields }).then(({ cart }) => cart as Cart))

      return { ok: true, note: cartNote(cart) }
    } catch {
      return { ok: false, message: t('cart.note.error') }
    }
  }

  /**
   * Applies the code a discount link left for an empty cart, once the cart holds something, then forgets it whatever
   * became of it: the field says so, like for a code the shopper typed
   */
  const applyPendingCode = async (): Promise<void> => {
    const code = cleanCode(readBrowserCookie(DISCOUNT_CODE_COOKIE))

    if (!code) return

    writeBrowserCookie(DISCOUNT_CODE_COOKIE, null, discountCookieOptions(0, location.protocol === 'https:'))

    await applyCode(code)
  }

  const lines = computed<CartLineState[]>(() => {
    const confirmed = cartLines(state.value.cart)
    // An add goes to the variant's line, the first one if the cart has several
    const firstLines = new Map<string, string | undefined>()

    for (const line of confirmed) if (!firstLines.has(line.variantId)) firstLines.set(line.variantId, line.id)

    // The changes on a line applied in order to its quantity: an add adds to it, a quantity replaces it
    const shown = confirmed.flatMap((line) => {
      const first = firstLines.get(line.variantId) === line.id
      const touched = changes.value.filter(change => change.variantId === line.variantId && (change.kind === 'add' ? first : change.lineId === line.id))
      const quantity = touched.reduce((total, change) => change.kind === 'add' ? total + change.quantity : change.quantity, line.quantity)

      return quantity > 0 ? [{ ...line, quantity, pending: touched.length > 0 }] : []
    })

    // Variants the cart doesn't hold yet show from the page that adds them, the newest first like the cart's lines
    const fresh = changes.value.filter((change): change is CartAdd => change.kind === 'add' && !firstLines.has(change.variantId))
      .reverse()
      .filter((change, index, list) => list.findIndex(other => other.variantId === change.variantId) === index)
      .map((change): CartLineState => {
        // No quantity can be set on a line Medusa hasn't created yet, so only adds count
        const quantity = changes.value.reduce((total, other) => other.kind === 'add' && other.variantId === change.variantId ? total + other.quantity : total, 0)
        const unitPrice = change.preview.unitPrice

        return {
          variantId: change.variantId,
          handle: change.preview.handle,
          title: change.preview.title,
          variantTitle: change.preview.variantTitle,
          thumbnail: change.preview.thumbnail,
          quantity,
          unitPrice,
          amount: unitPrice && { ...unitPrice, amount: unitPrice.amount * quantity, originalAmount: unitPrice.amount * quantity },
          pending: true
        }
      })

    return [...fresh, ...shown]
  })

  const orphanErrors = computed(() => [...errors].filter(([variantId]) => !lines.value.some(line => line.variantId === variantId)))

  // The notice, and the failures no line shows, like a product that couldn't be added. Kept here and not in the
  // component that shows it, so a failure before the drawer or the page is open still shows once one is
  const alert = computed((): CartAlert | undefined => {
    const message = notice.value?.message
    const orphans = orphanErrors.value.map(([, message]) => message)

    if (orphans.length) {
      const title = t('cart.error')
      // Each message once, and not the title again, like a failure without a reason of its own
      const description = [...new Set([message, ...orphans])].filter(text => text && text !== title).join(' ')

      return { title, description: description || undefined }
    }

    return message ? { title: message } : undefined
  })

  return {
    /** The cart as Medusa last answered, `null` when the visitor has none */
    cart: computed(() => state.value.cart),
    /** Whether the cart has been read, see `CartState` */
    ready: computed(() => state.value.ready),
    /** The id of the visitor's cart when it was found completed, see `CartState` */
    completed: computed(() => state.value.cart ? undefined : state.value.completed),
    /** The lines, newest first, with the changes still on their way */
    lines,
    /** How many items the lines hold, the count the header shows */
    count: computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0)),
    /** Whether a request on the cart is queued or running: the totals are Medusa's last ones until it answers */
    pending: computed(() => pending.value > 0),
    /** What the alert above the lines shows until it's closed: the notice, and failures on variants no line shows */
    alert,
    /** Closes the alert: a new notice or failure opens it again */
    dismissAlert: () => {
      setNotice()

      for (const [variantId] of orphanErrors.value) errors.delete(variantId)
    },
    /** The message of the last failure on a variant's line */
    lineError: (variantId: string) => errors.get(variantId),
    /** The last change that settled, for a live region, see `announce` */
    announcement: computed(() => announcement.value),
    /** What the discount code field says about the last code applied, or the codes Medusa left out */
    codeMessage: computed((): (CartCodeMessage & { message: string }) | undefined => codeMessage.value && { ...codeMessage.value, message: describeCode(codeMessage.value.kind, codeMessage.value.code, codeMessage.value.count) }),
    /** Closes the discount field's message */
    dismissCodeMessage: () => {
      codeMessage.value = undefined
    },
    /** Says something about codes in the discount field, like checkout's codes that waited for shipping, see `CartCodeMessage` */
    sayCodes: (kind: CartCodeMessage['kind'], codes: string[]) => {
      if (codes.length) setCodeMessage(kind, codes)
    },

    add,
    setQuantity,
    remove,
    refresh,
    settle,
    enter,
    move,
    change,
    forget,
    abandon,
    claim,
    mayOrder,
    applyCode,
    removeCode,
    saveNote,

    /** The browser's first read, see `app/plugins/cart.ts` */
    load: () => enqueue(() => loadRaw().catch(() => null)),
    /** Whether a cart read on the server belongs to another market than the page's, which the browser then moves */
    misplaced,
    /** The fields of every cart request on the current page, see `CHECKOUT_CART_FIELDS` */
    fields
  }
}

/** A cookie's value in the browser, or `null` on the server and for a value that can't be decoded */
export const readBrowserCookie = (name: string): string | null => {
  if (import.meta.server) return null

  const prefix = `${name}=`
  const value = document.cookie.split('; ').find(cookie => cookie.startsWith(prefix))?.slice(prefix.length)

  try {
    return value ? decodeURIComponent(value) : null
  } catch {
    return null
  }
}

/** Writes a cookie in the browser, or removes it when `value` is `null` and `maxAge` 0 */
export const writeBrowserCookie = (name: string, value: string | null, options: { path: string, maxAge: number, secure: boolean }) => {
  if (import.meta.server) return

  document.cookie = [
    `${name}=${value ? encodeURIComponent(value) : ''}`,
    `Path=${options.path}`,
    'SameSite=Lax',
    `Max-Age=${options.maxAge}`,
    ...(options.secure ? ['Secure'] : [])
  ].join('; ')
}

export type CartStore = ReturnType<typeof createCartStore>

/** The visitor's cart, see `createCartStore` */
export const useCart = (): CartStore => useNuxtApp().$cart

declare module '#app' {
  interface PageMeta {
    /** The cart page: the header's cart button doesn't open the drawer over it */
    cart?: boolean
    /**
     * A checkout page: the cart is read with `CHECKOUT_CART_FIELDS`, it is never cached, and it offers no agent tool,
     * see `app/layouts/checkout.vue`
     */
    checkout?: boolean
  }
}
