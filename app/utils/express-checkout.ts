import type { Cart } from '#shared/cart'
import type { HttpTypes } from '@medusajs/types'
import type {
  ExpressCheckoutAddress,
  LineItem,
  PaymentIntent,
  ShippingRate as WalletRate,
  Stripe,
  StripeElements,
  StripeError,
  StripeExpressCheckoutElement,
  StripeExpressCheckoutElementClickEvent,
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementShippingAddressChangeEvent,
  StripeExpressCheckoutElementShippingRateChangeEvent
} from '@stripe/stripe-js'

import { CHECKOUT_CART_FIELDS } from '#shared/cart'

// Express checkout: what a wallet's events do to a Medusa cart. A wallet is Apple Pay, Google Pay, Link or another
// one-tap method that Stripe's Express Checkout Element shows. The element is created from an amount and a currency,
// without a payment session, see `ExpressCheckout`, the component that renders the buttons; this module is everything
// that happens once one is pressed. The two places the buttons show differ only in the cart they pay and how they get
// it, see `WalletCartSource`: the product page creates a cart of its own on press, `useProductWalletCart`, and checkout
// pays the visitor's cart, `useVisitorWalletCart`.
//
// What a press does, in order:
// - `click`: answered at once, Stripe wants it within a second, with the lines the page already knows. The cart is
//   opened after the answer, in the background
// - `shippingaddresschange`: the wallet's partial address goes on the cart, country in lower case and state in the
//   province, the cart's shipping options come back as rates, cheapest first, and the first one is set on the cart
//   straight away, since the wallet selects it without an event. The element's amount follows the cart's total
// - `shippingratechange`: the rate goes on the cart, and the amount follows
// - `confirm`: the email and both full addresses go on the cart, the payment session starts, only now, the payment is
//   confirmed with Stripe, then the cart is completed and its confirmation opens
// - `cancel`: the element goes back to the amount it started from, and the cart is left as it was found, see `cancel`
//
// The amount the sheet shows is the amount charged. Neither Stripe nor Medusa checks it: Stripe confirmed a Link payment
// for more than its sheet showed, and completing a cart doesn't compare the payment with the cart. So the amount and
// currency the element last showed are remembered, once `elements.update` said it showed them, and the confirm fails in
// the sheet, before any money moves, when the cart's total, or the payment session's, is anything else. Amounts are
// compared in Stripe's minor units, see `toStripeAmount`.
//
// A failure before the payment is said in the sheet, and leaves the cart as it is, for the shopper to try again or to go
// through checkout. A payment that went through is recorded before the cart is completed, see `usePaidCarts`: should the
// order then fail, the return route shows the paid state for that cart, and nothing offers to pay it again

/** Medusa's Stripe provider, the one that takes wallet payments */
export const WALLET_PROVIDER = 'pp_stripe_stripe'

/** Stripe's limit: PayPal shows the first 10 rates, and the first is the one preselected */
const MAX_RATES = 10

/**
 * What the sheet shows before a cart is read, in the major unit like Medusa's amounts: the element's amount, which it
 * also goes back to after a cancel, and the lines that make it up
 */
export interface WalletPreview {
  total: number
  /** In lower case, like `usd` */
  currency: string
  lines: Array<{ name: string, total: number }>
}

/**
 * The cart a wallet pays, and how it's obtained: the one difference between the product page and checkout. Every
 * request asks for `fields`, at least `CHECKOUT_CART_FIELDS`
 */
export interface WalletCartSource {
  /** A cart of the wallet's own, rather than the visitor's: a payment without an order is recorded so, see `usePaidCarts` */
  own: boolean
  /** What the element shows while no sheet is open. Nothing while there is nothing to pay: the buttons hide then */
  preview: () => WalletPreview | undefined
  /** Whether a press may open the sheet now, checked at once, without a request: a press refused opens nothing */
  payable: () => boolean
  /** The cart to pay, opened on press once the press is answered */
  open: () => Promise<Cart>
  /**
   * The opened cart as it is at confirm, for what was done to it elsewhere meanwhile, like a payment in another browser:
   * `undefined` once it's gone, like completed in another tab
   */
  read: (cart: Cart) => Promise<Cart | undefined>
  /** Runs a request that changes the opened cart, and resolves with the cart Medusa answered */
  change: (cart: Cart, request: (cart: Cart, fields: string) => Promise<Cart>) => Promise<Cart>
  /** The sheet closed without a payment: what becomes of the opened cart, if it could be opened */
  cancel: (cart?: Cart) => Promise<void>
}

/**
 * - `idle`: the buttons wait for a press
 * - `open`: the sheet is open, and the cart follows what the shopper picks in it
 * - `paying`: the shopper confirmed, the payment is being made
 * - `placing`: the payment went through, the order is being placed
 * - `leaving`: the confirmation, or the return route, is opening
 * - `closing`: the sheet closed without a payment, and the cart is being left as it was found
 */
export type WalletState = 'idle' | 'open' | 'paying' | 'placing' | 'leaving' | 'closing'

/** The lines a cart shows in the sheet: each item and the shipping at their totals, with tax and less their discount */
export const cartPreview = (cart: Cart, label: (item: HttpTypes.StoreCartLineItem) => string, labels: { shipping: string, credit: string }): WalletPreview => ({
  total: Number(cart.total ?? 0),
  currency: cart.currency_code,
  lines: [
    ...(cart.items ?? []).map(item => ({ name: label(item), total: Number(item.total ?? 0) })),
    ...(cart.shipping_methods?.length
      ? [{ name: cart.shipping_methods.map(method => method.name).filter(Boolean).join(', ') || labels.shipping, total: Number(cart.shipping_total ?? 0) }]
      : []),
    ...(cart.credit_line_total ? [{ name: labels.credit, total: -Number(cart.credit_line_total) }] : [])
  ]
})

/**
 * The lines in Stripe's minor units, only when they add up to the amount the element shows: Medusa's totals carry
 * fractions of a minor unit, so lines rounded one by one can miss the rounded total, and a sheet whose lines don't add
 * up doesn't go on. No lines then: the sheet shows the total alone
 */
const toLineItems = (preview: WalletPreview, amount: number): LineItem[] | undefined => {
  try {
    const lines = preview.lines.map(line => ({
      name: line.name,
      amount: line.total < 0 ? -toStripeAmount(-line.total, preview.currency) : toStripeAmount(line.total, preview.currency)
    }))

    return lines.length && lines.reduce((sum, line) => sum + line.amount, 0) === amount ? lines : undefined
  } catch {
    return undefined
  }
}

/** The wallet's partial address, before confirm: the country, its state, the city and the postal code */
const partialAddress = (address: StripeExpressCheckoutElementShippingAddressChangeEvent['address']) => ({
  country_code: address.country.toLowerCase(),
  province: toProvinceCode(address.state, address.country),
  city: address.city || null,
  postal_code: address.postal_code || null
})

/**
 * A wallet's one full name as Medusa's first and last name: the first word is the first name, the rest the last name,
 * like `Mary` and `Jane Watson`, or `Gabriel` and `García Márquez`. Joined again, as every page shows a name, it's the
 * name the wallet gave. A single word is a first name alone
 */
export const splitName = (name?: string | null) => {
  const [first, ...rest] = (name ?? '').trim().split(/\s+/)

  return { first_name: first || null, last_name: rest.join(' ') || null }
}

const fullAddress = (name: string | undefined, address: ExpressCheckoutAddress, phone?: string) => ({
  ...splitName(name),
  address_1: address.line1 || null,
  address_2: address.line2 || null,
  city: address.city || null,
  province: toProvinceCode(address.state, address.country),
  postal_code: address.postal_code || null,
  country_code: address.country.toLowerCase(),
  phone: phone || null
})

/** Whether Stripe has the payment of an intent: it's taken, or set aside for a manual capture */
const isPaid = (intent?: Pick<PaymentIntent, 'status'> | null) => intent?.status === 'succeeded' || intent?.status === 'requires_capture'

/** A session Medusa or Stripe says took the payment, like one confirmed in another tab: the cart is never paid again */
const paidSession = (cart: Cart) => cart.payment_collection?.payment_sessions?.find(session =>
  session.status === 'authorized' || session.status === 'captured'
  || session.data?.status === 'succeeded' || session.data?.status === 'requires_capture')

/**
 * The mapping from a wallet's events to the cart, for one element. Call it in a component's setup; `attach` the element
 * once it's created, from the amount and currency of `source.preview()`. `state` says where a press is, and `sync`
 * makes the element follow a change of what the page would pay, like another variant, while no sheet is open
 */
export const useExpressCheckout = (source: WalletCartSource, options: {
  /** The countries the cart's region ships to, as Medusa's lower-case codes: a wallet address elsewhere is refused */
  countries: () => string[]
}) => {
  const medusa = useMedusa()
  const cartStore = useCart()
  const checkout = useCheckout()
  const paidCarts = usePaidCarts()
  const localePath = useLocalePath()
  const nuxtApp = useNuxtApp()
  const { t } = useI18n()

  const state = ref<WalletState>('idle')

  let stripe: Stripe | undefined
  let elements: StripeElements | undefined
  /** What the element shows, once `elements.update` said so: the amount in Stripe's minor units, and the currency */
  let shown: { amount: number, currency: string } | undefined
  /** The cart of the sheet open, opened on press */
  let opened: Promise<Cart> | undefined
  /** The client secrets this sheet confirmed a payment with, which a new session must not leave behind unpaid-for */
  const confirmed = new Set<string>()

  // The events one after the other: an address change waits for the one before, and a cancel for a confirm, so a cancel
  // during a confirm counts only once the confirm is over, and is ignored when the payment went through
  let queue: Promise<unknown> = Promise.resolve()

  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task)

    queue = run.catch(() => {})

    return run
  }

  /**
   * Has the element show an amount, and waits for Stripe to say it does: `false` when it couldn't, and the event being
   * answered is then refused, so the sheet never shows one amount while the cart holds another
   */
  const show = async (total: number, currency: string): Promise<boolean> => {
    if (!elements) return false

    let amount: number

    try {
      amount = toStripeAmount(total, currency)
    } catch {
      return false
    }

    if (shown?.amount === amount && shown.currency === currency) return true

    try {
      // Stripe.js resolves with the update's outcome, which its types leave out
      const result = await elements.update({ amount, ...(shown?.currency !== currency ? { currency } : {}) }) as unknown as { error?: StripeError } | undefined

      if (result?.error) return false
    } catch {
      return false
    }

    shown = { amount, currency }

    return true
  }

  /** The element back on what the page would pay, while no sheet is open */
  const sync = () => serial(async () => {
    const preview = source.preview()

    if (state.value === 'idle' && preview) await show(preview.total, preview.currency)
  })

  const cartLines = (cart: Cart) => toLineItems(cartPreview(cart, item => itemLabel(item), {
    shipping: t('expressCheckout.shipping'),
    credit: t('expressCheckout.credit')
  }), shown?.amount ?? NaN)

  const itemLabel = (item: HttpTypes.StoreCartLineItem) => t('expressCheckout.line', {
    title: [item.product_title, item.variant_title].filter(Boolean).join(', '),
    quantity: item.quantity
  })

  /** The cart's shipping options as the wallet's rates, cheapest first, without those that can't be chosen */
  const walletRates = async (cart: Cart): Promise<WalletRate[]> => {
    const rates = await listShippingRates(medusa, cart.id)

    return rates
      .filter((rate): rate is typeof rate & { amount: number } => typeof rate.amount === 'number' && !rate.unavailable)
      .slice(0, MAX_RATES)
      .map(rate => ({
        id: rate.id,
        displayName: rate.name,
        amount: toStripeAmount(rate.amount, cart.currency_code),
        ...(rate.description ? { deliveryEstimate: rate.description } : {})
      }))
  }

  const click = (event: StripeExpressCheckoutElementClickEvent) => {
    // Nothing to pay, a cart that can't be paid now, or a press while the last sheet is still being closed
    if (state.value !== 'idle' || !shown || !source.payable()) return event.reject()

    const preview = source.preview()
    const lineItems = preview && preview.currency === shown.currency ? toLineItems(preview, shown.amount) : undefined

    event.resolve(lineItems ? { lineItems } : {})

    state.value = 'open'
    confirmed.clear()
    opened = source.open()
    // Said to the shopper by the events that wait for it
    opened.catch(() => {})
  }

  const shippingAddressChange = (event: StripeExpressCheckoutElementShippingAddressChangeEvent) => serial(async () => {
    try {
      const country = event.address.country.toLowerCase()

      // An address outside the cart's region, which Medusa refuses: the wallet says it can't be shipped to
      if (!opened || !options.countries().includes(country)) return event.reject()

      let cart = await opened

      cart = await source.change(cart, (current, fields) => medusa.store.cart.update(current.id, { shipping_address: partialAddress(event.address) }, { fields }).then(({ cart }) => cart as Cart))

      const rates = await walletRates(cart)
      const first = rates[0]

      // No shipping option for the address: refused the same way
      if (!first) return event.reject()

      cart = await source.change(cart, (current, fields) => addShippingMethod(medusa, current.id, first.id, fields))

      if (!await show(Number(cart.total ?? 0), cart.currency_code)) return event.reject()

      const lineItems = cartLines(cart)

      event.resolve({ shippingRates: rates, ...(lineItems ? { lineItems } : {}) })
    } catch {
      event.reject()
    }
  })

  const shippingRateChange = (event: StripeExpressCheckoutElementShippingRateChangeEvent) => serial(async () => {
    try {
      if (!opened) return event.reject()

      const cart = await source.change(await opened, (current, fields) => addShippingMethod(medusa, current.id, event.shippingRate.id, fields))

      if (!await show(Number(cart.total ?? 0), cart.currency_code)) return event.reject()

      const lineItems = cartLines(cart)

      event.resolve(lineItems ? { lineItems } : {})
    } catch {
      event.reject()
    }
  })

  /** The return route for a cart: it completes it, and shows the paid state for a payment without an order */
  const leaveFor = async (cartId: string) => {
    state.value = 'leaving'

    await nuxtApp.runWithContext(() => navigateTo(localePath({ path: '/checkout/return', query: { cart_id: cartId } }), { replace: true }))
  }

  /**
   * The payment went through: recorded before anything else, so whatever happens next this cart is never paid again,
   * then the order is placed and its confirmation opens. A step the bank still wants is finished first. An order that
   * isn't placed sends the shopper to the return route, which tries again and otherwise shows the paid state
   */
  const place = async (cartId: string, secret: string) => {
    paidCarts.mark(cartId, WALLET_PROVIDER, { wallet: source.own })
    state.value = 'placing'

    let outcome = await checkout.complete(cartId)

    if (outcome.type === 'failure' && outcome.failure === 'requires_more' && stripe) {
      const { paymentIntent } = await stripe.handleNextAction({ clientSecret: secret }).catch(() => ({ paymentIntent: undefined }))

      if (isPaid(paymentIntent)) outcome = await checkout.complete(cartId)
    }

    if (outcome.type === 'order') {
      state.value = 'leaving'

      return await checkout.finish(outcome.orderId, cartId)
    }

    await leaveFor(cartId)
  }

  /**
   * A payment this sheet already confirmed, on a session Medusa has since replaced, like after the total changed: read
   * again before a new session starts, so the one that may have gone through is never paid a second time
   */
  const earlierPayment = async (): Promise<PaymentIntent | undefined> => {
    for (const secret of confirmed) {
      const read = await stripe?.retrievePaymentIntent(secret).catch(() => undefined)

      if (read?.paymentIntent && (isPaid(read.paymentIntent) || read.paymentIntent.status === 'processing')) return read.paymentIntent
    }
  }

  const confirm = (event: StripeExpressCheckoutElementConfirmEvent) => serial(async () => {
    // A second confirm for the same payment, like a double press, while the first is on its way or done
    if (state.value !== 'open' || !opened || !stripe || !elements) return

    state.value = 'paying'

    /** Said in the sheet, before any money moved: the cart stays as it is, the shopper can try again or close it */
    const fail = (reason: 'fail' | 'invalid_shipping_address' | 'invalid_billing_address' | 'invalid_payment_data' | 'address_unserviceable' = 'fail', message?: string) => {
      state.value = 'open'
      event.paymentFailed({ reason, ...(message ? { message } : {}) })
    }

    const { error: invalid } = await elements.submit()

    if (invalid) return fail('invalid_payment_data', invalid.message)

    let cart: Cart

    try {
      const fresh = await source.read(await opened)

      if (!fresh) return fail('fail', t('expressCheckout.errors.cart'))

      cart = fresh
    } catch {
      return fail('fail', t('expressCheckout.errors.cart'))
    }

    // Paid already, like in another tab or browser: never a second payment. The return route says what became of it
    if (paidCarts.get(cart.id, cart) || paidSession(cart)) {
      state.value = 'leaving'
      event.paymentFailed({ reason: 'fail', message: t('expressCheckout.errors.paid') })

      return await leaveFor(cart.id)
    }

    // A signed-in customer pays only for their own cart, see `useCart().mayOrder`
    if (!await cartStore.mayOrder(cart.id)) return fail('fail', t('expressCheckout.errors.owner'))

    const shipping = event.shippingAddress
    const billing = event.billingDetails

    if (!shipping?.address?.country) return fail('invalid_shipping_address')

    const shippingAddress = fullAddress(shipping.name || billing?.name, shipping.address, billing?.phone)
    // The billing address the wallet gives, or the shipping address when it gives no country
    const billingAddress = billing?.address?.country ? fullAddress(billing.name || shipping.name, billing.address, billing.phone) : shippingAddress

    try {
      cart = await source.change(cart, (current, fields) => updateCheckoutCart(medusa, current.id, {
        ...(billing?.email ? { email: billing.email } : {}),
        shipping_address: shippingAddress,
        billing_address: billingAddress
      }, fields))
    } catch (error) {
      const status = (error as { status?: unknown } | undefined)?.status

      return fail(status === 400 ? 'invalid_shipping_address' : 'fail', status === 400 ? undefined : t('expressCheckout.errors.cart'))
    }

    // The rate the wallet shows, on the cart: Medusa may have dropped the method with the full address
    const rateId = event.shippingRate?.id

    try {
      if (rateId && cart.shipping_methods?.[0]?.shipping_option_id !== rateId) {
        cart = await source.change(cart, (current, fields) => addShippingMethod(medusa, current.id, rateId, fields))
      }
    } catch {
      return fail('address_unserviceable')
    }

    // A cart is never completed without a shipping method
    if (!cart.shipping_methods?.length) return fail('address_unserviceable')

    const total = () => {
      try {
        return toStripeAmount(Number(cart.total ?? 0), cart.currency_code)
      } catch {
        return NaN
      }
    }
    const changed = () => fail('fail', t('expressCheckout.errors.changed', { total: formatMoney(Number(cart.total ?? 0), cart.currency_code, nuxtApp.$i18n.locale.value) }))

    // The cart is what the sheet shows, before any payment intent exists
    if (!shown || total() !== shown.amount || cart.currency_code !== shown.currency) return changed()

    // The session started only now, after the last change to the cart. One this sheet already started for the same
    // total is used again, like after a declined card: its intent is the one confirmed, never a second one
    let session = currentPaymentSession(cart, WALLET_PROVIDER)

    if (!session || session.data?.status !== 'requires_payment_method') {
      const earlier = await earlierPayment()

      if (earlier) {
        state.value = 'leaving'
        event.paymentFailed({ reason: 'fail', message: t('expressCheckout.errors.paid') })

        return isPaid(earlier) ? await place(cart.id, earlier.client_secret ?? '') : await leaveFor(cart.id)
      }

      try {
        cart = await source.change(cart, (current, fields) => startPaymentSession(medusa, current, WALLET_PROVIDER, fields))
      } catch {
        return fail('fail', t('expressCheckout.errors.session'))
      }

      session = currentPaymentSession(cart, WALLET_PROVIDER)
    }

    const secret = session?.data?.client_secret

    if (!session || typeof secret !== 'string') return fail('fail', t('expressCheckout.errors.session'))

    // The payment intent is for what the sheet shows: Medusa created it from the cart's total
    if (session.data?.amount !== shown.amount || String(session.data?.currency).toLowerCase() !== shown.currency) return changed()

    confirmed.add(secret)

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      clientSecret: secret,
      confirmParams: { return_url: stripeReturnUrl(localePath('/checkout/return'), cart.id) },
      // A wallet that leaves the site comes back to the return route, which completes the cart named in the URL
      redirect: 'if_required'
    })

    let intent = paymentIntent

    // From here on the sheet says what became of the payment itself, like a refused card: `paymentFailed` is only for
    // before `confirmPayment`, and Stripe throws when it's called after. Back to open, so the shopper can try again,
    // with the same intent, or close the sheet
    const unpaid = () => {
      state.value = 'open'
    }

    // A card refused, or details to fix: Stripe's message, in the sheet
    if (error && (error.type === 'card_error' || error.type === 'validation_error')) return unpaid()

    // Anything else, like a lost connection, doesn't say whether the payment went through: the intent is read again.
    // Still unknown, trying again confirms the same intent, which can't take a second payment
    if (error) intent = (await stripe.retrievePaymentIntent(secret).catch(() => undefined))?.paymentIntent

    if (isPaid(intent)) return await place(cart.id, secret)

    // A method that takes time: the return route waits for it, and the webhook completes the cart once it's through
    if (intent?.status === 'processing') return await leaveFor(cart.id)

    unpaid()
  })

  const cancel = () => serial(async () => {
    // A cancel after the payment went through, or once the order is on its way: ignored
    if (state.value !== 'open') return

    state.value = 'closing'

    const cart = await opened?.catch(() => undefined)

    opened = undefined

    try {
      await source.cancel(cart)
    } finally {
      state.value = 'idle'

      const preview = source.preview()

      if (preview) await show(preview.total, preview.currency)
    }
  })

  /** Wires the element's events, once it's created from `source.preview()`'s amount and currency */
  const attach = (client: Stripe, group: StripeElements, element: StripeExpressCheckoutElement, start: { amount: number, currency: string }) => {
    stripe = client
    elements = group
    shown = start

    element.on('click', click)
    element.on('shippingaddresschange', shippingAddressChange)
    element.on('shippingratechange', shippingRateChange)
    element.on('confirm', confirm)
    element.on('cancel', cancel)
  }

  return { state: readonly(state), attach, sync }
}

/**
 * The product page's cart: a cart of its own, created on press with the chosen variant and quantity, so the visitor's
 * cart, its cookie and the header's count stay as they are, whatever happens in the sheet. It's created like the
 * visitor's cart, in the page's market's region and language, with the publishable key's sales channel, and with the
 * customer's token when someone is signed in, so it's theirs from the start and its order lands in their account. A
 * discount code, typed in the cart or brought by a discount link, stays the visitor's cart's: Medusa's automatic
 * promotions apply to this one as to any cart.
 *
 * A cancel abandons it, as the spec has it: nothing holds its id, not a cookie nor the page, and the next press starts
 * a new one with the variant and quantity chosen then. Medusa's Store API can't delete a cart, so it stays in the
 * backend like any cart a visitor leaves
 */
export const useProductWalletCart = (choice: () => { variantId: string, quantity: number, title: string, total: number, currency: string } | undefined): WalletCartSource => {
  const medusa = useMedusa()
  const nuxtApp = useNuxtApp()
  const { t } = useI18n()
  const { store } = useAppConfig()

  return {
    own: true,
    preview: () => {
      const chosen = choice()

      return chosen && {
        total: chosen.total,
        currency: chosen.currency,
        lines: [{ name: t('expressCheckout.line', { title: chosen.title, quantity: chosen.quantity }), total: chosen.total }]
      }
    },
    payable: () => !!choice(),
    open: async () => {
      const chosen = choice()

      if (!chosen) throw new Error('Nothing to buy')

      const market = resolveMarket(nuxtApp.$i18n.locale.value, store.locales)
      const { cart } = await medusa.store.cart.create({
        region_id: market.regionId,
        ...(market.storeLocale ? { locale: market.storeLocale } : {}),
        items: [{ variant_id: chosen.variantId, quantity: chosen.quantity }]
      }, { fields: CHECKOUT_CART_FIELDS })

      return cart as Cart
    },
    // Nobody else holds its id: no other tab nor browser can have paid it meanwhile
    read: async cart => cart,
    change: (cart, request) => request(cart, CHECKOUT_CART_FIELDS),
    cancel: async () => {}
  }
}

/**
 * Checkout's cart: the visitor's, through the cart store, so the summary and the header follow what the sheet does to
 * it. A cancel puts back what the steps had saved on it before the press: the email, both addresses and the shipping
 * option. Medusa has no way to take a shipping method off a cart, so one the wallet set on a cart that had none stays,
 * unless the address put back drops it
 */
export const useVisitorWalletCart = (labels: () => { item: (item: HttpTypes.StoreCartLineItem) => string, shipping: string, credit: string }): WalletCartSource => {
  const cartStore = useCart()
  const medusa = useMedusa()
  const paidCarts = usePaidCarts()

  /** What the cart held before the press, put back on a cancel */
  let before: { id: string, email?: string | null, shipping: string, billing: string, address: Record<string, unknown>, billingAddress: Record<string, unknown>, optionId?: string } | undefined

  /** An address as the cart update takes it back: no address is an empty one, which Medusa takes, unlike none */
  const addressBody = (address?: HttpTypes.StoreCartAddress | null) =>
    Object.fromEntries(Object.entries(pickAddress(address)).filter(([, value]) => value !== null && value !== '')) as Record<string, unknown>

  const addressKey = (address?: HttpTypes.StoreCartAddress | null) => JSON.stringify(addressBody(address))

  return {
    own: false,
    preview: () => {
      const cart = cartStore.cart.value

      if (!cart?.items?.length) return undefined

      const { item, shipping, credit } = labels()

      return cartPreview(cart, item, { shipping, credit })
    },
    payable: () => {
      const cart = cartStore.cart.value

      return !!cart?.items?.length && !isFreeCart(cart) && !paidCarts.get(cart.id, cart) && !paidSession(cart)
    },
    open: async () => {
      await cartStore.settle()

      const cart = cartStore.cart.value

      if (!cart) throw new Error('No cart')

      before = {
        id: cart.id,
        email: cart.email,
        shipping: addressKey(cart.shipping_address),
        billing: addressKey(cart.billing_address),
        address: addressBody(cart.shipping_address),
        billingAddress: addressBody(cart.billing_address),
        optionId: cart.shipping_methods?.[0]?.shipping_option_id ?? undefined
      }

      return cart
    },
    // Read again, as "Place order" does: another tab, or a browser signed in to the same account, may have paid it, or
    // placed its order. The cart store keeps what Medusa answers, and forgets a cart that's completed
    read: async (cart) => {
      await cartStore.refresh()

      const current = cartStore.cart.value

      return current?.id === cart.id ? current : undefined
    },
    change: (cart, request) => cartStore.change((current, fields) => {
      // The visitor's cart changed under the sheet, like a new cart made in another tab: not this one's to change
      if (current.id !== cart.id) throw new Error('The cart changed')

      return request(current, fields)
    }),
    cancel: async () => {
      const saved = before
      const cart = cartStore.cart.value

      before = undefined

      if (!saved || cart?.id !== saved.id || paidCarts.get(cart.id, cart)) return

      const body: Pick<HttpTypes.StoreUpdateCart, 'email' | 'shipping_address' | 'billing_address'> = {}

      if (saved.email && cart.email !== saved.email) body.email = saved.email
      if (addressKey(cart.shipping_address) !== saved.shipping) body.shipping_address = saved.address
      if (addressKey(cart.billing_address) !== saved.billing) body.billing_address = saved.billingAddress

      try {
        if (Object.keys(body).length) await cartStore.change((current, fields) => updateCheckoutCart(medusa, current.id, body, fields))

        const optionId = saved.optionId

        if (optionId && cartStore.cart.value?.shipping_methods?.[0]?.shipping_option_id !== optionId) {
          await cartStore.change((current, fields) => addShippingMethod(medusa, current.id, optionId, fields))
        }
      } catch {
        // The cart shows as Medusa holds it
        await cartStore.refresh()
      }
    }
  }
}
