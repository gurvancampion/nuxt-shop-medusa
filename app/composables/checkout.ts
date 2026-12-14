import { CART_COOKIE } from '#shared/cart'

/** How long `finish` waits for the confirmation to show before forgetting the cart anyway, in milliseconds */
const FORGET_AFTER = 5000

/** The order `finish` is opening, so a second caller, like the page finding the cart completed meanwhile, waits for it */
let finishing: { orderId: string, done: Promise<void> } | undefined

/**
 * Checkout's operations on the visitor's cart, see `app/utils/checkout.ts`. Each change runs in the cart's queue with
 * `useCart().change()`, so the cart it answers with is the one the summary, the header and the other steps show.
 * They take no component: a step calls them, and so can anything else on a checkout page, like wallet buttons
 */
export const useCheckout = () => {
  const cart = useCart()
  const medusa = useMedusa()
  const localePath = useLocalePath()
  // Taken now: `navigateTo` needs the app's context, which is gone after the order's `await`
  const router = useRouter()
  const nuxtApp = useNuxtApp()
  const paidCarts = usePaidCarts()

  /** The cart's email and addresses. Without a billing address, the shipping address is the billing address */
  const saveInformation = (input: { email: string, shipping: AddressOutput, billing?: AddressOutput }) =>
    cart.change((current, fields) => updateCheckoutCart(medusa, current.id, {
      email: input.email,
      shipping_address: input.shipping,
      billing_address: input.billing ?? input.shipping
    }, fields))

  /** The cart's shipping options as rates, cheapest first, see `listShippingRates` */
  const shippingRates = () => {
    const cartId = cart.cart.value?.id

    return cartId ? listShippingRates(medusa, cartId) : Promise.resolve([])
  }

  // Codes Medusa left out while the cart had no shipping method, like a free shipping code typed on the first step:
  // they took nothing off then. They're applied again once there is a shipping method, see `keepShippingCodes`
  const waiting = useState<string[]>('checkout:waiting-codes', () => [])

  /**
   * Sets the cart's shipping method, then applies the codes that waited for one, see `keepShippingCodes`. The discount
   * field then says the codes that still take nothing off weren't applied, whatever the others did: the shopper was told
   * they would be. A request that failed says so instead
   */
  const setShippingMethod = async (optionId: string, data?: Record<string, unknown>) => {
    const updated = await cart.change((current, fields) => addShippingMethod(medusa, current.id, optionId, fields, data))
    const codes = waiting.value
    const results: CartCodeResult[] = []

    waiting.value = []

    for (const code of codes) results.push(await cart.applyCode(code))

    const failed = results.filter(result => result.kind === 'error')

    if (failed.length) cart.sayCodes('error', failed.map(result => result.code))
    else cart.sayCodes('unapplied', results.filter(result => result.kind === 'inapplicable' || result.kind === 'waiting').map(result => result.code))

    return updated
  }

  /**
   * Keeps the codes Medusa leaves out while the cart has no shipping method, for `setShippingMethod` to apply again.
   * The discount field says such a code applies once a shipping option is chosen, see `CartCodeMessage`. For the
   * page, which calls it once
   */
  const keepShippingCodes = () => watch(() => cart.codeMessage.value?.id, () => {
    const message = cart.codeMessage.value

    if (message?.kind !== 'waiting' || cart.cart.value?.shipping_methods?.length) return
    if (!waiting.value.includes(message.code)) waiting.value = [...waiting.value, message.code]
  })

  /**
   * The ids of the payment providers enabled for the cart's region. Which of them checkout offers is
   * `checkoutPaymentProviders(ids)`: kept apart, so the ids can go in a page's payload, the providers' components can't
   */
  const enabledPaymentProviders = (regionId: string) => listPaymentProviderIds(medusa, regionId)

  /**
   * Starts a payment session with a provider, see `startPaymentSession`. The cart then holds it. Not for a signed-in
   * customer's cart whose customer is someone else, see `useCart().mayOrder`
   */
  const startSession = async (providerId: string, data?: Record<string, unknown>) => {
    const cartId = cart.cart.value?.id

    if (cartId && !await cart.mayOrder(cartId)) throw new Error('The cart is not the signed-in customer\'s')

    return cart.change((current, fields) => startPaymentSession(medusa, current, providerId, fields, data))
  }

  /**
   * Completes a cart, the visitor's unless another is named, see `completeCart`. A signed-in customer can't place the
   * order of a cart whose customer is someone else, see `useCart().mayOrder`
   */
  const complete = async (cartId = cart.cart.value?.id): Promise<CompletionOutcome> => {
    if (!cartId) return { type: 'failure', failure: 'missing', message: '' }
    if (!await cart.mayOrder(cartId)) return { type: 'failure', failure: 'owner', message: '' }

    return completeCart(medusa, cartId)
  }

  /**
   * After the order: the visitor's cart is forgotten when it's the one completed, so the header, the drawer and the
   * cookie are empty, and the confirmation replaces the checkout page in the history, so going back doesn't return to
   * a checkout whose cart is gone. The tab remembers the order, for a checkout page opened again from the history
   */
  const finish = (orderId: string, cartId: string): Promise<void> => {
    if (finishing?.orderId === orderId) return finishing.done

    const done = showOrder(orderId, cartId).finally(() => {
      if (finishing?.done === done) finishing = undefined
    })

    finishing = { orderId, done }

    return done
  }

  const showOrder = async (orderId: string, cartId: string) => {
    // The order holds the payment now: checkout no longer needs to keep the cart from a second one, see `usePaidCarts`
    paidCarts.release(cartId)

    try {
      sessionStorage.setItem(LAST_ORDER_KEY, orderId)
    } catch {
      // Storage can be off, the order is placed either way
    }

    const forget = () => {
      waiting.value = []

      if (cart.cart.value?.id === cartId || cart.completed.value === cartId || readBrowserCookie(CART_COOKIE) === cartId) cart.forget()
    }

    // The cart is forgotten once the confirmation shows: checkout stays as it was meanwhile, rather than showing an
    // empty cart while the order loads. A confirmation that doesn't show, like one whose order couldn't be read, is
    // waited for a few seconds at most
    let stop = () => {}
    let timer: ReturnType<typeof setTimeout> | undefined
    const shown = new Promise<void>((resolve) => {
      stop = nuxtApp.hooks.hookOnce('page:finish', () => resolve())
      timer = setTimeout(resolve, FORGET_AFTER)
    })

    try {
      if (!await router.replace(localePath(`/checkout/confirmation/${orderId}`))) await shown
    } finally {
      stop()
      clearTimeout(timer)
      forget()
    }
  }

  /**
   * Opens the order a completed cart became, like one `useCart().completed` names: completing a completed cart again
   * gives its order, Medusa never places a second one. Resolves with the failure when the order can't be had
   */
  const openOrder = async (cartId: string): Promise<CompletionOutcome | undefined> => {
    const outcome = await complete(cartId)

    if (outcome.type !== 'order') return outcome

    await finish(outcome.orderId, cartId)
  }

  /** The last order placed in this tab, read in the browser only */
  const placed = (): string | undefined => {
    try {
      const id = sessionStorage.getItem(LAST_ORDER_KEY)

      return id && isOrderId(id) ? id : undefined
    } catch {
      return undefined
    }
  }

  return { saveInformation, shippingRates, setShippingMethod, keepShippingCodes, enabledPaymentProviders, startSession, complete, finish, openOrder, placed }
}

/** Whether a value has the shape of a Medusa order id, like `order_01JZ…`. It goes into a route's path */
export const isOrderId = (value: unknown): value is string => typeof value === 'string' && /^order_[0-9a-z]+$/i.test(value)
