import type { HttpTypes } from '@medusajs/types'

/** The fields of the customer checkout reads: the account's email, and the saved addresses */
const CHECKOUT_CUSTOMER_FIELDS = 'id,email,first_name,last_name,*addresses'

/**
 * How long the customer may take to read, in seconds: on the server render, like the cart's, then in the browser. Past
 * that checkout shows the guest's first step, which still places the order
 */
const SERVER_TIMEOUT = 3
const BROWSER_TIMEOUT = 10

/** Where checkout keeps the customer: a key that starts with `customer`, so it goes when the session ends */
const CHECKOUT_CUSTOMER_KEY = 'customer:checkout'

/**
 * Reads the signed-in customer for checkout, for their email and saved addresses, see `useCheckoutCustomer`. Checkout's
 * page waits for it, so the first step renders on the server with the customer's addresses. Only the page reads it:
 * the components it fills share the answer, and a failed read isn't sent again by each of them.
 *
 * Unlike the account's pages, a token the backend refuses doesn't send the visitor to sign in: checkout doesn't need an
 * account. The token is removed, `expired` says so, and the shopper goes on as a guest with the same cart, which
 * Medusa completes without a token. A cart that was already the customer's still places the order in their account.
 * Any other failure, like the backend not answering in time, shows no saved address and keeps the session: a server
 * render that couldn't read the customer reads it again once the page has hydrated
 */
export const loadCheckoutCustomer = async (): Promise<void> => {
  const medusa = useMedusa()
  const { signedIn } = useCustomerSession()
  const { expired } = useCheckoutCustomer()
  const missed = useState('checkout:customer-missed', () => false)

  const request = useAsyncData(CHECKOUT_CUSTOMER_KEY, async (): Promise<HttpTypes.StoreCustomer | null> => {
    if (!signedIn.value) return null

    try {
      const { customer } = await withTimeout(signal => medusa.client.fetch<HttpTypes.StoreCustomerResponse>('/store/customers/me', {
        query: { fields: CHECKOUT_CUSTOMER_FIELDS },
        signal
      }), import.meta.server ? SERVER_TIMEOUT : BROWSER_TIMEOUT)

      expired.value = false

      return customer
    } catch (error) {
      if (isUnauthorized(error)) {
        expired.value = true
        medusa.client.clearToken()
      } else if (import.meta.server) {
        missed.value = true
      }

      return null
    }
  }, { default: () => null, watch: [signedIn] })

  if (import.meta.client && missed.value) {
    missed.value = false
    onNuxtReady(() => request.refresh())
  }

  await request
}

/** The signed-in customer on checkout, read by `loadCheckoutCustomer`: `null` for a guest, or while it can't be read */
export const useCheckoutCustomer = () => ({
  customer: useNuxtData<HttpTypes.StoreCustomer | null>(CHECKOUT_CUSTOMER_KEY).data,
  /** The backend refused the token, which was removed: the shopper goes on as a guest */
  expired: useState('checkout:session-expired', () => false)
})

/**
 * A customer's saved addresses that can be used for a cart: those in a country of its region. The default one for
 * `section` first, then the default one for the other, then the newest
 */
export const usableAddresses = (
  addresses: HttpTypes.StoreCustomerAddress[] | undefined,
  countries: string[],
  section: 'shipping' | 'billing'
) => {
  const first = section === 'shipping' ? 'is_default_shipping' : 'is_default_billing'
  const second = section === 'shipping' ? 'is_default_billing' : 'is_default_shipping'

  return (addresses ?? [])
    .filter(address => !!address.country_code && countries.includes(address.country_code.toLowerCase()))
    .sort((a, b) => Number(!!b[first]) - Number(!!a[first])
      || Number(!!b[second]) - Number(!!a[second])
      || b.created_at.localeCompare(a.created_at))
}
