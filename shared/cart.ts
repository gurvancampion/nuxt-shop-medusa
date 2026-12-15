import type { HttpTypes } from '@medusajs/types'
import type { ProductPrice } from './utils/product'

import { currencyDigits, roundToTotal, toMinorUnits } from './utils/money'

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
 * - Its promotions and the adjustments they made on the lines and the shipping, with their tax rates, are what the
 *   summary's row for each promotion is computed from, see `cartSummary`
 * - Its `metadata` holds the note, see `CART_NOTE_KEY`
 * - `customer.id` is the customer it belongs to: a guest's, created by Medusa for their email, or a signed-in
 *   customer's, see `useCart().claim`. Medusa answers it with `customer_id` too, which it doesn't take on its own
 */
export const CART_FIELDS = [
  'id',
  'region_id',
  'customer.id',
  'currency_code',
  'locale',
  'completed_at',
  'metadata',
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
  'promotions.id',
  'promotions.code',
  'promotions.is_automatic',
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
  'items.adjustments.amount',
  'items.adjustments.code',
  'items.adjustments.promotion_id',
  'items.adjustments.is_tax_inclusive',
  'items.tax_lines.rate',
  'shipping_methods.id',
  'shipping_methods.adjustments.amount',
  'shipping_methods.adjustments.code',
  'shipping_methods.adjustments.promotion_id',
  'shipping_methods.tax_lines.rate'
].join(',')

const ADDRESS_FIELDS = ['first_name', 'last_name', 'company', 'address_1', 'address_2', 'city', 'postal_code', 'province', 'country_code', 'phone']

/**
 * The fields of the cart on checkout pages: `CART_FIELDS`, and what checkout reads besides, see `app/utils/checkout.ts`.
 * The email and the addresses are only read there, so they are only ever in the payload of a checkout page, which is
 * never cached, and never in the payload of a page that could be:
 * - The email and both addresses, which checkout's first step fills in
 * - Each shipping method's option, name and amount, for the shipping step
 * - The payment collection and its sessions: checkout starts a session once the address and the shipping are set, and
 *   a new one when Medusa deleted it after a change to the total or the currency. A session's `data` is what its
 *   provider's component needs in the browser, like a card payment's client secret, also after a reload. The collection
 *   whole, `payment_collection.*`: Medusa leaves its amounts out when they're named one by one, and the captured and
 *   refunded amounts say whether a paid cart's payment was refunded, see `isRefunded`
 */
export const CHECKOUT_CART_FIELDS = [
  CART_FIELDS,
  'email',
  ...ADDRESS_FIELDS.map(field => `shipping_address.${field}`),
  ...ADDRESS_FIELDS.map(field => `billing_address.${field}`),
  'shipping_methods.shipping_option_id',
  'shipping_methods.name',
  'shipping_methods.amount',
  'shipping_methods.is_tax_inclusive',
  'payment_collection.*',
  'payment_collection.payment_sessions.id',
  'payment_collection.payment_sessions.provider_id',
  'payment_collection.payment_sessions.status',
  'payment_collection.payment_sessions.amount',
  'payment_collection.payment_sessions.currency_code',
  'payment_collection.payment_sessions.data'
].join(',')

/**
 * A cart read with `CART_FIELDS`. Medusa's `StoreCart` type has neither its `locale`, which the routes return and take
 * since v2.22, nor `credit_line_total` or `customer`, which they return
 */
export type Cart = HttpTypes.StoreCart & {
  locale?: string | null
  credit_line_total?: number
  customer?: { id: string } | null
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

/** A promotion on the cart, see `cartPromotions` */
export interface CartPromotion {
  id: string
  code: string
  /**
   * Applied by Medusa to every cart that meets its conditions, without a code to enter. The shopper can't remove it:
   * Medusa applies it again on the next change
   */
  automatic: boolean
}

/** What a cart and an order both have of their promotions: an order read with `promotions.code` has the same */
interface PromotionsSource {
  promotions?: Array<{ id: string, code?: string | null, is_automatic?: boolean | null }> | null
}

/**
 * The cart's promotions: the codes the shopper entered that Medusa kept, and the automatic promotions. Medusa only keeps
 * a promotion that takes something off the cart, see `promotionOutcome`. An order's promotions read the same way
 */
export const cartPromotions = (cart: PromotionsSource | null | undefined): CartPromotion[] => (cart?.promotions ?? [])
  .flatMap(promotion => promotion.code ? [{ id: promotion.id, code: promotion.code, automatic: !!promotion.is_automatic }] : [])

/** The promotion of a code on the cart, whatever its letter case: Medusa's codes are case sensitive, shoppers aren't */
export const findPromotion = (cart: Cart | null | undefined, code: string) =>
  cartPromotions(cart).find(promotion => promotion.code.toLowerCase() === code.toLowerCase())

/** One row of the summary, in the cart's or the order's currency, see `cartSummary` */
export interface CartSummaryRow {
  kind: 'subtotal' | 'discount' | 'shipping' | 'tax' | 'credit'
  amount: number
  /**
   * On a discount row, its promotion's code. Missing on the one row that shows a discount Medusa's totals hold and no
   * promotion explains, which shouldn't happen
   */
  code?: string
  /** On a discount row, whether its promotion is automatic, see `CartPromotion` */
  automatic?: boolean
}

export interface CartSummary {
  rows: CartSummaryRow[]
  total: number
  /**
   * The total without the promotions, crossed out next to it: the total plus Medusa's `discount_total`, which includes
   * the tax the promotions take off, whether the rows do or not. Missing without a promotion
   */
  undiscounted?: number
  /**
   * When the prices include tax, the tax the total includes, said under it rather than as a row. Missing when the prices
   * don't include tax, and while the tax isn't known and is zero, see `SummaryOptions`
   */
  includedTax?: number
  /** Whether the rows and the total include tax, see `cartSummary` */
  inclusive: boolean
  currencyCode: string
}

/** Medusa's adjustment of a line or a shipping method, read with `CART_FIELDS` or `ORDER_FIELDS` */
interface Adjustment {
  amount?: number | string | null
  code?: string | null
  promotion_id?: string | null
  is_tax_inclusive?: boolean | null
}

interface TaxLine {
  rate?: number | string | null
}

/**
 * What the summary reads of a cart or an order: the same fields on both, see `CART_FIELDS` and `ORDER_FIELDS`. Medusa
 * computes an order's totals the same way as its cart's, so an order reads like the cart it came from
 */
export interface SummarySource extends PromotionsSource {
  currency_code: string
  total?: number | null
  item_subtotal?: number | null
  item_total?: number | null
  original_item_total?: number | null
  shipping_subtotal?: number | null
  shipping_total?: number | null
  original_shipping_total?: number | null
  discount_total?: number | null
  discount_tax_total?: number | null
  tax_total?: number | null
  credit_line_total?: number | null
  items?: Array<{ is_tax_inclusive?: boolean | null, adjustments?: unknown, tax_lines?: unknown }> | null
  shipping_methods?: Array<{ adjustments?: unknown, tax_lines?: unknown }> | null
}

/** The tax rate of a line or a shipping method, as a fraction: Medusa adds up the rates of its tax lines, in percent */
const taxRate = (lines?: TaxLine[] | null) =>
  (lines ?? []).reduce((sum, line) => sum + (Number(line.rate) || 0), 0) / 100

/**
 * What each promotion takes off, in the summary's terms: with tax when `inclusive`, without it otherwise. Medusa keeps
 * one adjustment per promotion on each line and shipping method it lowers, and computes the line's totals from them
 * (see `calculateAdjustmentTotal` in `@medusajs/utils`): an adjustment's amount includes tax when it says so, which
 * only a line's can, and the tax on the rest is added at the line's rate
 */
const promotionAmounts = (source: SummarySource, inclusive: boolean) => {
  const amounts = new Map<string, number>()

  const add = (adjustments: Adjustment[] | null | undefined, rate: number, adjustmentIncludesTax: (adjustment: Adjustment) => boolean) => {
    for (const adjustment of adjustments ?? []) {
      const key = adjustment.promotion_id ?? adjustment.code
      const amount = Number(adjustment.amount) || 0

      if (!key || !amount) continue

      const withTax = adjustmentIncludesTax(adjustment)
      const value = inclusive ? (withTax ? amount : amount * (1 + rate)) : (withTax ? amount / (1 + rate) : amount)

      amounts.set(key, (amounts.get(key) ?? 0) + value)
    }
  }

  for (const item of source.items ?? []) {
    add(item.adjustments as Adjustment[] | undefined, taxRate(item.tax_lines as TaxLine[] | undefined), adjustment => !!adjustment.is_tax_inclusive)
  }

  // A shipping method's adjustment never includes tax
  for (const method of source.shipping_methods ?? []) {
    add(method.adjustments as Adjustment[] | undefined, taxRate(method.tax_lines as TaxLine[] | undefined), () => false)
  }

  return amounts
}

/**
 * One discount row per promotion, automatic promotions first, which split Medusa's own discount total `discount` in
 * proportion to what each promotion's adjustments take off. Their sum is then exactly Medusa's, whatever its rounding
 */
const discountRows = (source: SummarySource, inclusive: boolean, discount: number): CartSummaryRow[] => {
  const amounts = promotionAmounts(source, inclusive)
  const promotions = cartPromotions(source).sort((a, b) => Number(b.automatic) - Number(a.automatic))
  const shares = promotions.flatMap((promotion) => {
    const amount = (amounts.get(promotion.id) ?? 0) + (amounts.get(promotion.code) ?? 0)

    return amount ? [{ promotion, amount }] : []
  })
  const sum = shares.reduce((total, share) => total + share.amount, 0)

  if (!sum) return [{ kind: 'discount', amount: discount }]

  return shares.map(({ promotion, amount }) => ({
    kind: 'discount',
    amount: discount * amount / sum,
    code: promotion.code,
    automatic: promotion.automatic
  }))
}

/** What the summary knows besides the amounts, see `cartSummary` */
export interface SummaryOptions {
  /**
   * The tax is known: the cart has the shipping address it is computed from, like in checkout once the address is in,
   * or it is an order. The tax then shows even when it is zero. Before that, a zero tax is only not computed yet
   */
  taxed?: boolean
  /** The shipping is known: the shipping row then shows even at zero, like for an order. A cart shows it once it has a method */
  shipped?: boolean
}

/**
 * The rows of the summary of a cart or an order, which add up to its total. The same rule for the cart, checkout, the
 * confirmation and the account's orders, so a purchase reads the same from the cart to the order. Medusa's total is
 * the items' and the shipping's amounts, with tax, less the promotions and the credit lines (see `decorateCartTotals`
 * in `@medusajs/utils`). The prices are shown as the store entered them:
 * - When every line's price includes tax, like in most of Europe, the rows do too, like the product page: subtotal,
 *   then the promotions, then shipping. The tax has no row: `includedTax` says how much of the total is tax
 * - Otherwise the rows are without tax: subtotal, promotions, shipping, then the tax on its own row
 *
 * The subtotal is before promotions, and each promotion has its own row, see `discountRows`. Shipping shows once
 * there is a shipping method, tax once it is known or not zero, credit when it isn't zero. Each row is rounded to the
 * currency's minor unit so that the rows add up to the total shown
 */
export const cartSummary = (source: SummarySource, options: SummaryOptions = {}): CartSummary => {
  const items = source.items ?? []
  const inclusive = items.length > 0 && items.every(item => item.is_tax_inclusive)
  const shipped = options.shipped || (source.shipping_methods?.length ?? 0) > 0
  const tax = source.tax_total ?? 0

  const discount = inclusive
    ? -((source.original_item_total ?? 0) - (source.item_total ?? 0) + (source.original_shipping_total ?? 0) - (source.shipping_total ?? 0))
    : -((source.discount_total ?? 0) - (source.discount_tax_total ?? 0))

  const rows: Array<CartSummaryRow & { always?: boolean }> = [
    { kind: 'subtotal', amount: (inclusive ? source.original_item_total : source.item_subtotal) ?? 0, always: true },
    ...discount ? discountRows(source, inclusive, discount) : [],
    { kind: 'shipping', amount: (inclusive ? source.original_shipping_total : source.shipping_subtotal) ?? 0, always: shipped },
    ...inclusive ? [] : [{ kind: 'tax' as const, amount: tax, always: !!options.taxed }],
    { kind: 'credit', amount: -(source.credit_line_total ?? 0) }
  ]

  const digits = currencyDigits(source.currency_code)
  const amounts = roundToTotal(rows.map(row => row.amount), source.total ?? 0, digits)

  return {
    rows: rows
      .map((row, index) => ({ ...row, amount: amounts[index]! }))
      .filter(row => row.always || row.amount !== 0)
      .map(({ always: _, ...row }) => row),
    // Rounded like the rows, and like `Intl` shows it
    total: toMinorUnits(source.total ?? 0, digits) / 10 ** digits,
    ...(source.discount_total ?? 0) > 0 && { undiscounted: (source.total ?? 0) + source.discount_total! },
    ...inclusive && (tax || options.taxed) && { includedTax: roundToTotal([tax], tax, digits)[0] },
    inclusive,
    currencyCode: source.currency_code
  }
}

/** The key of the cart's metadata that holds the shopper's note. Medusa copies the cart's metadata to the order */
export const CART_NOTE_KEY = 'note'

/** The longest note, in characters: room for delivery instructions or a gift message */
export const CART_NOTE_MAX_LENGTH = 500

/** The cart's note, or an empty string */
export const cartNote = (cart: Cart | null | undefined) => {
  const note = cart?.metadata?.[CART_NOTE_KEY]

  return typeof note === 'string' ? note : ''
}

/**
 * A note as it's saved: plain text, with Windows line ends made `\n`, without the control characters a text field
 * can't show and PostgreSQL refuses in JSON (`\u0000` fails the whole request), nor the bidirectional overrides that
 * would show the text in another order in the admin than it was written in, trimmed and cut to `CART_NOTE_MAX_LENGTH`
 * characters. It's always shown as text, never as HTML
 */
export const cleanNote = (value: string) => [...value
  .replace(/\r\n?/g, '\n')
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
  .trim()]
  .slice(0, CART_NOTE_MAX_LENGTH)
  .join('')
  .trim()

/**
 * The cookie of a discount link's code that waits for the cart to hold something: Medusa only keeps a code that takes
 * something off the cart, so a link opened with an empty cart, or none, leaves its code here. The browser applies it
 * after the next add, then removes the cookie, see `server/routes/discount/[code].get.ts`
 */
export const DISCOUNT_CODE_COOKIE = 'discount_code'

/** How long a discount link's code waits for an add, in seconds */
export const DISCOUNT_CODE_MAX_AGE = 60 * 60 * 24 * 7

/**
 * The cookie that tells the page a discount link opened what became of its code, like `applied:WELCOME10`, see
 * `DiscountLinkOutcome`. Only this site's server sets it, it holds no message, only an outcome the page words itself and
 * the code shown as text, and it's read once after the page has loaded, then removed. A query parameter would be cached
 * with the page, and anyone could write one into a link
 */
export const DISCOUNT_NOTICE_COOKIE = 'discount_notice'

/** How long the page has to read a discount link's outcome, in seconds */
export const DISCOUNT_NOTICE_MAX_AGE = 60

/**
 * What a discount link did with its code:
 * - `applied`: it's on the cart and takes something off
 * - `pending`: the cart is empty, it applies after the next add, see `DISCOUNT_CODE_COOKIE`
 * - `invalid`: no promotion has it
 * - `inapplicable`: Medusa accepted it but it takes nothing off the cart, see `promotionOutcome`
 * - `error`: the backend couldn't be reached or isn't configured
 */
export type DiscountLinkOutcome = 'applied' | 'pending' | 'invalid' | 'inapplicable' | 'error'

const DISCOUNT_LINK_OUTCOMES: DiscountLinkOutcome[] = ['applied', 'pending', 'invalid', 'inapplicable', 'error']

/** A discount link's outcome as the notice cookie holds it, see `DISCOUNT_NOTICE_COOKIE` */
export const formatDiscountNotice = (outcome: DiscountLinkOutcome, code: string) => `${outcome}:${code}`

/** The outcome and the code of the notice cookie, or `undefined` for a value that isn't one */
export const parseDiscountNotice = (value: string | null | undefined) => {
  const separator = value?.indexOf(':') ?? -1
  const outcome = value?.slice(0, separator) as DiscountLinkOutcome
  const code = cleanCode(value?.slice(separator + 1))

  return separator > 0 && code && DISCOUNT_LINK_OUTCOMES.includes(outcome) ? { outcome, code } : undefined
}

/** The attributes of the two discount link cookies: first-party on the whole site, like the cart's */
export const discountCookieOptions = (maxAge: number, secure: boolean) => ({
  path: '/',
  sameSite: 'lax' as const,
  secure,
  maxAge
})

/** The longest code a shopper can enter, in characters, which is also what a discount link accepts */
export const PROMOTION_CODE_MAX_LENGTH = 100

/** A code as the shopper typed it, without spaces around it, or `undefined` when there's none or it can't be one */
export const cleanCode = (value: unknown) => {
  const code = typeof value === 'string' ? value.trim() : ''

  // eslint-disable-next-line no-control-regex
  return code && code.length <= PROMOTION_CODE_MAX_LENGTH && !/[\u0000-\u001F\u007F]/.test(code) ? code : undefined
}

/** The most characters of a code a message quotes: a longer one is cut, ending in `…` */
const QUOTED_CODE_MAX_LENGTH = 40

/**
 * A code as a message quotes it, from any text, even one `cleanCode` refused: without control and invisible formatting
 * characters (bidirectional overrides, zero-width spaces), its spaces collapsed, and at most `QUOTED_CODE_MAX_LENGTH`
 * characters, counted in code points
 */
export const quotedCode = (value: unknown) => {
  const text = (typeof value === 'string' ? value : '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()
  const characters = Array.from(text)

  return characters.length > QUOTED_CODE_MAX_LENGTH ? `${characters.slice(0, QUOTED_CODE_MAX_LENGTH - 1).join('')}…` : text
}

/**
 * Whether Medusa refused a code because no promotion has it: 400 `invalid_data`, "The promotion code … is invalid",
 * from the promotion routes, and from cart creation with `promo_codes`. A code that exists, but is expired, inactive,
 * used up or doesn't apply, is accepted and changes nothing, see `promotionOutcome`
 */
export const isUnknownCode = (error: unknown) => {
  const { status, message } = (error ?? {}) as { status?: unknown, message?: unknown }

  return status === 400 && typeof message === 'string' && /promotion code .* is invalid/i.test(message)
}

/**
 * Adds a code with `send`, which answers with the cart. Medusa's codes are case sensitive and shoppers type them
 * any way, so a code Medusa doesn't know is tried again in capitals, the usual way to write them. Resolves with the
 * cart and the code Medusa took, or rejects with Medusa's last error
 */
export const addPromotionCode = async <T extends Cart>(code: string, send: (code: string) => Promise<T>) => {
  const upper = code.toUpperCase()

  try {
    return { cart: await send(code), code }
  } catch (error) {
    if (upper === code || !isUnknownCode(error)) throw error

    return { cart: await send(upper), code: upper }
  }
}

/**
 * What adding a code did, from the cart Medusa answered with. Medusa answers 200 to any code a promotion has, and only
 * links the promotion to the cart when it takes something off it: a code that is expired, inactive, used up, in
 * another currency, for items the cart doesn't hold or with a condition the cart doesn't meet, is left out without a
 * word. Its absence from the cart's promotions is the only sign, so `inapplicable` covers all of them
 */
export const promotionOutcome = (cart: Cart, code: string): 'applied' | 'automatic' | 'inapplicable' => {
  const promotion = cartPromotions(cart).find(promotion => promotion.code === code)

  if (!promotion) return 'inapplicable'

  return promotion.automatic ? 'automatic' : 'applied'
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
