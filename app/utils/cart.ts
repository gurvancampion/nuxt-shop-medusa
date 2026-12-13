import type { NuxtApp } from '#app'
import type { Cart, CartFailure, CartLine } from '#shared/cart'
import type { Market } from '#shared/types/market'
import type { HttpTypes } from '@medusajs/types'

import { CART_COOKIE, CART_FIELDS, cartCookieOptions, cartFailure, cartLines, isCartId } from '#shared/cart'

/** The cart as Medusa last answered, kept in the page's payload so the browser starts from what the server rendered */
export interface CartState {
  /**
   * Whether the cart has been read. The server render reads it on the pages it renders for each visitor. A cached page,
   * or a cart the server couldn't read, is read in the browser once the page has hydrated, see `app/plugins/cart.ts`
   */
  ready: boolean
  /** Read with `CART_FIELDS`. `null` when the visitor has no cart */
  cart: Cart | null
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
   * - `removed`: lines without a price in the new market were removed when the cart moved to it
   */
  kind: 'load' | 'move' | 'removed'
  message: string
  /** When it was set, so a notice the visitor closed shows again when it happens again */
  at: number
}

/** How long the cart may take to load in the browser, in seconds */
const CART_TIMEOUT = 10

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

  /** Products being added, shown before Medusa answers */
  const adds = shallowRef<Array<{ variantId: string, quantity: number, preview: CartLinePreview }>>([])
  /** The quantity asked for each line, by line id, until Medusa answers. 0 removes the line */
  const quantities = reactive(new Map<string, number>())
  /** The message of the last failure on each line, by variant id: a line still being added has no id yet */
  const errors = reactive(new Map<string, string>())
  /** A message about the whole cart, like a cart that couldn't be loaded, and when it was set */
  const notice = ref<CartNotice>()
  /** The requests queued or running */
  const pending = ref(0)

  // The cookie, read again before each use: another tab may have created a cart, or finished checkout, since
  const readCookie = (): string | null => {
    if (import.meta.server) return null

    const prefix = `${CART_COOKIE}=`
    const value = document.cookie.split('; ').find(cookie => cookie.startsWith(prefix))?.slice(prefix.length)

    try {
      const cartId = value && decodeURIComponent(value)

      return isCartId(cartId) ? cartId : null
    } catch {
      return null
    }
  }

  const writeCookie = (cartId: string | null) => {
    if (import.meta.server) return

    const options = cartCookieOptions(cartId, location.protocol === 'https:')

    document.cookie = [
      `${CART_COOKIE}=${cartId ? encodeURIComponent(cartId) : ''}`,
      `Path=${options.path}`,
      'SameSite=Lax',
      `Max-Age=${options.maxAge}`,
      ...(options.secure ? ['Secure'] : [])
    ].join('; ')
  }

  // One request at a time, in order. A task never rejects the queue: its own caller gets its failure
  let queue: Promise<unknown> = Promise.resolve()

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    pending.value++

    const run = queue.then(task)

    queue = run.catch(() => {})

    return run.finally(() => pending.value--)
  }

  const setNotice = (kind?: CartNotice['kind'], message?: string) => {
    notice.value = kind && message ? { kind, message, at: Date.now() } : undefined
  }

  /** Keeps the cart Medusa answered with, and the cookie for another 30 days */
  const commit = (cart: Cart) => {
    if (cart.completed_at) return forget()

    state.value = { ready: true, cart }
    writeCookie(cart.id)
  }

  /**
   * Drops the cart: removes the cookie, so the next add creates a new cart in the page's market. For a cart that no
   * longer exists or is already completed, and for checkout once the order is placed
   */
  const forget = () => {
    state.value = { ready: true, cart: null }
    quantities.clear()
    writeCookie(null)
  }

  /** The cart with that id, or `null` when it no longer exists or is already completed */
  const fetchCart = async (cartId: string, seconds = CART_TIMEOUT): Promise<Cart | null> => {
    try {
      const { cart } = await withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${cartId}`, {
        query: { fields: CART_FIELDS },
        signal
      }), seconds)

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
   * and named in a notice. Medusa also keeps a line's price before a sale (`compare_at_unit_price`) in the old
   * currency, and only sets it again when the line changes, so the lines that have one are saved again with their own
   * quantity
   */
  const moveRaw = async (current: Cart, target: Market): Promise<Cart> => {
    let cart = current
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
        cart = (await medusa.store.cart.deleteLineItem(cart.id, item.id, { fields: CART_FIELDS })).parent!
      }

      if (unpriced.length) {
        setNotice('removed', t('cart.notices.removed', { items: unpriced.map(item => item.product_title ?? item.title).join(', ') }, unpriced.length))
      }
    }

    cart = (await medusa.store.cart.update(cart.id, {
      region_id: target.regionId,
      ...(target.storeLocale ? { locale: target.storeLocale } : {})
    }, { fields: CART_FIELDS })).cart

    for (const item of cart.items ?? []) {
      if (item.compare_at_unit_price == null) continue

      try {
        cart = (await medusa.store.cart.updateLineItem(cart.id, item.id, { quantity: item.quantity }, { fields: CART_FIELDS })).cart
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

    if (!cartId) {
      forget()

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
      forget()

      return null
    }

    if (misplaced(cart)) {
      try {
        cart = await moveRaw(cart, market())
      } catch {
        setNotice('move', t('cart.notices.move'))
      }
    }

    commit(cart)

    return cart
  }

  /**
   * The cart to change: the one already read, unless the cookie now names another one, like a cart created in another
   * tab, or none. `null` when the visitor has no cart. Rejects when the backend can't be reached, so a cart that only
   * failed to load is never replaced
   */
  const current = async (): Promise<Cart | null> => {
    const cartId = readCookie()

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
        return (await medusa.store.cart.createLineItem(cart.id, { variant_id: variantId, quantity }, { fields: CART_FIELDS })).cart
      } catch (error) {
        const failure = cartFailure(error)

        // A 404 can also be a variant that no longer exists: the cart decides
        if ((failure !== 'missing' && failure !== 'completed') || await fetchCart(cart.id)) throw error

        forget()
      }
    }

    const target = market()
    const { cart: created } = await medusa.store.cart.create({
      region_id: target.regionId,
      ...(target.storeLocale ? { locale: target.storeLocale } : {}),
      items: [{ variant_id: variantId, quantity }]
    }, { fields: CART_FIELDS })

    return created
  }

  /**
   * Adds a variant. Its line shows at once, from `preview` when the cart doesn't hold the variant yet. Resolves once
   * Medusa has answered, with the failure's message on the line when it refused, like for more than the stock
   */
  const add = (variantId: string, quantity: number, preview: CartLinePreview): Promise<CartResult> => {
    const entry = { variantId, quantity, preview }

    adds.value = [...adds.value, entry]
    errors.delete(variantId)

    return enqueue(async (): Promise<CartResult> => {
      try {
        if (!hasBackend(nuxtApp)) throw new Error('No backend')

        commit(await addRaw(variantId, quantity))

        return { ok: true }
      } catch (error) {
        return await fail(error, variantId)
      } finally {
        adds.value = adds.value.filter(item => item !== entry)
      }
    })
  }

  // Sends the quantity last asked for a line, then again if the shopper changed it while the request was running
  const syncLine = async (lineId: string): Promise<CartResult> => {
    const quantity = quantities.get(lineId)
    const line = state.value.cart?.items?.find(item => item.id === lineId)

    if (quantity === undefined || !line || !state.value.cart) {
      quantities.delete(lineId)

      return { ok: true }
    }

    if (quantity === line.quantity) {
      quantities.delete(lineId)

      return { ok: true }
    }

    const cartId = state.value.cart.id

    try {
      const cart = quantity === 0
        ? (await medusa.store.cart.deleteLineItem(cartId, lineId, { fields: CART_FIELDS })).parent!
        : (await medusa.store.cart.updateLineItem(cartId, lineId, { quantity }, { fields: CART_FIELDS })).cart

      commit(cart)

      if (quantities.get(lineId) === quantity) {
        quantities.delete(lineId)

        return { ok: true }
      }

      return await syncLine(lineId)
    } catch (error) {
      quantities.delete(lineId)

      const failure = cartFailure(error)

      // The cart no longer exists, or another tab removed the line: what the cart now holds is the answer
      if (failure === 'missing' || failure === 'completed') {
        const cart = await fetchCart(cartId).catch(() => undefined)

        if (cart === null) {
          forget()

          return { ok: true }
        }

        if (cart && !cart.items?.some(item => item.id === lineId)) {
          commit(cart)

          return { ok: true }
        }
      }

      return await fail(error, line.variant_id ?? '')
    }
  }

  /** Sets a line's quantity. Quick changes in a row send only the last one, see `createCartStore` */
  const setQuantity = (lineId: string, quantity: number): Promise<CartResult> => {
    const line = state.value.cart?.items?.find(item => item.id === lineId)

    if (line?.variant_id) errors.delete(line.variant_id)

    const queued = quantities.has(lineId)

    quantities.set(lineId, Math.max(0, Math.floor(quantity)))

    // A request for this line is already queued, it sends the new quantity
    if (queued) return Promise.resolve({ ok: true })

    return enqueue(() => syncLine(lineId))
  }

  /** Removes a line */
  const remove = (lineId: string) => setQuantity(lineId, 0)

  /** Reads the cart again, after the changes already queued */
  const refresh = () => enqueue(() => loadRaw().catch(() => null))

  /** Moves the cart to a market, see `moveRaw`. The page's market is the one a cart is read in, so this is rarely needed */
  const move = (target: Market) => enqueue(async () => {
    const cart = await current().catch(() => null)

    if (!cart || !misplaced(cart, target)) return cart

    try {
      const moved = await moveRaw(cart, target)

      commit(moved)

      return moved
    } catch {
      setNotice('move', t('cart.notices.move'))

      return cart
    }
  })

  /**
   * Runs a request that changes the cart, after the ones already queued, and keeps the cart it answers with. For the
   * steps that later build on the cart, like discount codes, the note or checkout:
   *
   * ```ts
   * await useCart().change((cart, fields) => medusa.store.cart.update(cart.id, { email }, { fields }).then(({ cart }) => cart))
   * ```
   *
   * `fields` is `CART_FIELDS`, which the request must ask for. It rejects with Medusa's error. When the cart no longer
   * exists or is already completed, it is forgotten and the call rejects with a `CartError` of `missing`, also when
   * the visitor has no cart
   */
  const change = <T extends Cart>(request: (cart: Cart, fields: string) => Promise<T>): Promise<T> => enqueue(async () => {
    const cart = await current()

    if (!cart) throw new CartError('missing')

    try {
      const changed = await request(cart, CART_FIELDS)

      commit(changed)

      return changed
    } catch (error) {
      const failure = cartFailure(error)

      if ((failure === 'missing' || failure === 'completed') && await fetchCart(cart.id).catch(() => cart) === null) {
        forget()

        throw new CartError('missing', { cause: error })
      }

      throw error
    }
  })

  const lines = computed<CartLineState[]>(() => {
    const confirmed = cartLines(state.value.cart)
    const added = new Map<string, number>()

    for (const item of adds.value) added.set(item.variantId, (added.get(item.variantId) ?? 0) + item.quantity)

    const shown = confirmed.flatMap((line) => {
      const asked = line.id ? quantities.get(line.id) : undefined
      const adding = added.get(line.variantId) ?? 0
      const quantity = (asked ?? line.quantity) + adding

      return quantity > 0 ? [{ ...line, quantity, pending: asked !== undefined || adding > 0 }] : []
    })

    // Variants the cart doesn't hold yet show from the page that adds them, the newest first like the cart's lines
    const fresh = [...adds.value].reverse()
      .filter((item, index, list) => !confirmed.some(line => line.variantId === item.variantId) && list.findIndex(other => other.variantId === item.variantId) === index)
      .map((item): CartLineState => {
        const quantity = added.get(item.variantId)!
        const unitPrice = item.preview.unitPrice

        return {
          variantId: item.variantId,
          handle: item.preview.handle,
          title: item.preview.title,
          variantTitle: item.preview.variantTitle,
          thumbnail: item.preview.thumbnail,
          quantity,
          unitPrice,
          amount: unitPrice && { ...unitPrice, amount: unitPrice.amount * quantity, originalAmount: unitPrice.amount * quantity },
          pending: true
        }
      })

    return [...fresh, ...shown]
  })

  return {
    /** The cart as Medusa last answered, `null` when the visitor has none */
    cart: computed(() => state.value.cart),
    /** Whether the cart has been read, see `CartState` */
    ready: computed(() => state.value.ready),
    /** The lines, newest first, with the changes still on their way */
    lines,
    /** How many items the lines hold, the count the header shows */
    count: computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0)),
    /** Whether a request on the cart is queued or running: the totals are Medusa's last ones until it answers */
    pending: computed(() => pending.value > 0),
    /** A message about the whole cart, and when it was set */
    notice: computed(() => notice.value),
    /** Messages of failures on variants the lines no longer show, like a product that couldn't be added */
    orphanErrors: computed(() => [...errors].filter(([variantId]) => !lines.value.some(line => line.variantId === variantId)).map(([, message]) => message)),
    /** The message of the last failure on a variant's line */
    lineError: (variantId: string) => errors.get(variantId),
    dismissNotice: () => setNotice(),

    add,
    setQuantity,
    remove,
    refresh,
    move,
    change,
    forget,

    /** The browser's first read, see `app/plugins/cart.ts` */
    load: () => enqueue(() => loadRaw().catch(() => null)),
    /** Whether a cart read on the server belongs to another market than the page's, which the browser then moves */
    misplaced
  }
}

export type CartStore = ReturnType<typeof createCartStore>

/** The visitor's cart, see `createCartStore` */
export const useCart = (): CartStore => useNuxtApp().$cart

declare module '#app' {
  interface PageMeta {
    /** The cart page: the header's cart button doesn't open the drawer over it */
    cart?: boolean
  }
}
