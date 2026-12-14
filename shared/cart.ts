import type { HttpTypes } from '@medusajs/types'
import type { ProductPrice } from './utils/product'

import { currencyDigits, roundToTotal } from './utils/money'

// The cart as Medusa's Store API returns it, and what the drawer, the cart page and the header read from it. Plain
// functions on Medusa's own types, so a server route, like the discount link, can use them too

/**
 * The cookie that keeps the id of the visitor's cart. The browser reads and writes it, since its Medusa client calls the
 * cart routes itself, so it can't be HTTP-only. The server render reads it on the pages it renders for each visitor,
 * see `app/plugins/cart.ts`
 */
export const CART_COOKIE = 'cart_id'

/**
 * Whether a cookie's value has the shape of a Medusa cart id, like `cart_01JZ…`. It goes into the cart routes' path, so
 * anything else, like a value someone typed, is no cart
 */
export const isCartId = (value: unknown): value is string => typeof value === 'string' && /^cart_[0-9a-z]+$/i.test(value)

/** How long a cart is kept without a change, in seconds. Every change to the cart starts the time again */
export const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

export interface CartCookieOptions {
  path: string
  sameSite: 'lax'
  secure: boolean
  maxAge: number
}

/**
 * The cookie's attributes: first-party on the whole site, `SameSite=Lax` so a link from another site still opens the
 * visitor's cart, `Secure` when the page is served over HTTPS, and kept for 30 days after the last change
 */
export const cartCookieOptions = (cartId: string | null, secure: boolean): CartCookieOptions => ({
  path: '/',
  sameSite: 'lax',
  secure,
  // Removing the cookie writes it again, already expired
  maxAge: cartId ? CART_COOKIE_MAX_AGE : 0
})

/**
 * The fields of the cart routes that the drawer, the cart page and the header read, in the `fields` parameter of every
 * cart request. They replace the routes' defaults. Medusa drops a field that isn't on its allowed list without a word,
 * so each one was checked against v2.23.2:
 * - A line's `product_title` and `variant_title` come translated in the cart's `locale`. Its variant's options aren't
 *   on the list, the variant title holds their values, like `S / Noir`
 * - `compare_at_unit_price` is the price before a sale price list, set when the line is added or its quantity changes
 * - A line's `subtotal` is before its promotions and without tax, its `total` after them with tax, see `cartLine`
 * - The cart's totals are those `cartSummary` adds up
 */
export const CART_FIELDS = [
  'id',
  'region_id',
  'currency_code',
  'locale',
  'completed_at',
  'total',
  'item_subtotal',
  'item_total',
  'original_item_total',
  'shipping_subtotal',
  'shipping_total',
  'original_shipping_total',
  'discount_total',
  'discount_tax_total',
  'tax_total',
  'credit_line_total',
  'items.id',
  'items.created_at',
  'items.variant_id',
  'items.product_handle',
  'items.product_title',
  'items.variant_title',
  'items.thumbnail',
  'items.quantity',
  'items.unit_price',
  'items.compare_at_unit_price',
  'items.is_tax_inclusive',
  'items.subtotal',
  'items.total',
  'items.original_total',
  'items.discount_total',
  'items.discount_tax_total',
  'shipping_methods.id'
].join(',')

/**
 * A cart read with `CART_FIELDS`. Medusa's `StoreCart` type has neither its `locale`, which the routes return and take
 * since v2.22, nor `credit_line_total`, which they return
 */
export type Cart = HttpTypes.StoreCart & {
  locale?: string | null
  credit_line_total?: number
}

/** A line of a cart read with `CART_FIELDS` */
export type CartItem = HttpTypes.StoreCartLineItem

/** What a line of the drawer and the cart page shows */
export interface CartLine {
  /** The line's id. A line still being added, which the cart doesn't hold yet, has none */
  id?: string
  variantId: string
  /** The product's handle, for the link to its page */
  handle?: string
  title: string
  /** The variant's title, which holds its option values, like `S / Black`. Missing for a product without options */
  variantTitle?: string
  thumbnail?: string
  quantity: number
  /** The price of one, crossed out next to its original price when a sale price list lowered it */
  unitPrice?: ProductPrice
  /** The line's amount, crossed out next to its amount before promotions when one lowered it */
  amount?: ProductPrice
}

/** Medusa's title for the only variant of a product without options */
const DEFAULT_VARIANT_TITLE = 'Default variant'

/**
 * A line's amounts in the same terms as the product page's prices: with tax when its price includes tax, without it
 * otherwise. The line's amount is after its promotions, and before them as its original amount
 */
const lineAmounts = (item: CartItem) => {
  const inclusive = !!item.is_tax_inclusive
  const before = inclusive ? item.original_total : item.subtotal
  const discount = inclusive ? item.discount_total : (item.discount_total ?? 0) - (item.discount_tax_total ?? 0)

  return { before: before ?? 0, after: (before ?? 0) - (discount ?? 0) }
}

/** What the drawer and the cart page show of a line */
export const cartLine = (item: CartItem, currencyCode: string): CartLine => {
  const { before, after } = lineAmounts(item)
  const variantTitle = item.variant_title && item.variant_title !== DEFAULT_VARIANT_TITLE && item.variant_title !== item.product_title
    ? item.variant_title
    : undefined

  return {
    id: item.id,
    variantId: item.variant_id ?? '',
    handle: item.product_handle ?? undefined,
    title: item.product_title ?? item.title,
    variantTitle,
    thumbnail: item.thumbnail ?? undefined,
    quantity: item.quantity,
    unitPrice: {
      amount: item.unit_price,
      originalAmount: Math.max(item.compare_at_unit_price ?? item.unit_price, item.unit_price),
      currencyCode
    },
    amount: { amount: after, originalAmount: before, currencyCode }
  }
}

/** The cart's lines, newest first: a product just added shows at the top of the drawer */
export const cartLines = (cart: Cart | null | undefined): CartLine[] => [...cart?.items ?? []]
  .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || b.id.localeCompare(a.id))
  .map(item => cartLine(item, cart!.currency_code))

/** How many items the cart holds, the count the header shows */
export const cartQuantity = (cart: Cart | null | undefined) =>
  (cart?.items ?? []).reduce((sum, item) => sum + item.quantity, 0)

/** One row of the cart summary, in the cart's currency, see `cartSummary` */
export interface CartSummaryRow {
  kind: 'subtotal' | 'discount' | 'shipping' | 'tax' | 'credit'
  amount: number
}

export interface CartSummary {
  rows: CartSummaryRow[]
  total: number
  currencyCode: string
}

/**
 * The rows of the summary, which add up to the cart's total. Medusa's total is the items' and the shipping's amounts,
 * with tax, less the promotions and the credit lines (see `decorateCartTotals` in `@medusajs/utils`):
 * - When the cart's prices include tax, like in most of Europe, the rows do too, like the product page: subtotal, then
 *   the promotions, then shipping. The tax is part of them, so it has no row
 * - Otherwise the rows are without tax, like the account's order page: subtotal, promotions, shipping, then the tax
 *
 * The subtotal is before promotions. Shipping only shows once the cart has a shipping method, tax and credit when they
 * aren't zero. Each row is rounded to the currency's minor unit so that the rows add up to the total shown
 */
export const cartSummary = (cart: Cart): CartSummary => {
  const items = cart.items ?? []
  const inclusive = items.length > 0 && items.every(item => item.is_tax_inclusive)
  const shipped = (cart.shipping_methods?.length ?? 0) > 0

  const rows: Array<CartSummaryRow & { always?: boolean }> = inclusive
    ? [
        { kind: 'subtotal', amount: cart.original_item_total ?? 0, always: true },
        { kind: 'discount', amount: -((cart.original_item_total ?? 0) - (cart.item_total ?? 0) + (cart.original_shipping_total ?? 0) - (cart.shipping_total ?? 0)) },
        { kind: 'shipping', amount: cart.original_shipping_total ?? 0, always: shipped }
      ]
    : [
        { kind: 'subtotal', amount: cart.item_subtotal ?? 0, always: true },
        { kind: 'discount', amount: -((cart.discount_total ?? 0) - (cart.discount_tax_total ?? 0)) },
        { kind: 'shipping', amount: cart.shipping_subtotal ?? 0, always: shipped },
        { kind: 'tax', amount: cart.tax_total ?? 0 }
      ]

  rows.push({ kind: 'credit', amount: -(cart.credit_line_total ?? 0) })

  const amounts = roundToTotal(rows.map(row => row.amount), cart.total ?? 0, currencyDigits(cart.currency_code))

  return {
    rows: rows
      .map((row, index) => ({ kind: row.kind, amount: amounts[index]!, always: row.always }))
      .filter(row => row.always || row.amount !== 0)
      .map(({ kind, amount }) => ({ kind, amount })),
    total: cart.total ?? 0,
    currencyCode: cart.currency_code
  }
}

/**
 * Why a cart request failed, from Medusa's answer. The SDK's error keeps the status and the message, not the error's
 * `type` or `code`, so the messages are matched, as Medusa v2.23.2 words them:
 * - `stock`: 400 `not_allowed`, code `insufficient_inventory`, "Some variant does not have the required inventory",
 *   when adding or raising a quantity asks for more than the variant has in the sales channel's stock locations. A
 *   variant that doesn't manage its inventory, or allows backorders, is never refused
 * - `price`: 400 `invalid_data`, "Variants with IDs … do not have a price", for a variant without a price in the cart's
 *   region, or "Items … do not have a price"
 * - `completed`: 400 `invalid_data`, "Cart … is already completed."
 * - `missing`: 404 `not_found`, for a cart or a line that doesn't exist. A line route answers the same for a deleted cart
 *   and for a line another tab removed, so the cart is read again to tell them apart
 * - `error`: anything else, like the backend being unreachable
 */
export type CartFailure = 'stock' | 'price' | 'completed' | 'missing' | 'error'

export const cartFailure = (error: unknown): CartFailure => {
  const { status, message } = (error ?? {}) as { status?: unknown, message?: unknown }
  const text = typeof message === 'string' ? message : ''

  if (status === 404) return 'missing'
  if (status !== 400) return 'error'
  if (/required inventory/i.test(text)) return 'stock'
  if (/do not have a price/i.test(text)) return 'price'
  if (/already completed/i.test(text)) return 'completed'

  return 'error'
}
