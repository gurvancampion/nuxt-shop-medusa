import type { HttpTypes } from '@medusajs/types'

/** The fields of the customer checkout reads: the account's email, and the saved addresses */
const CHECKOUT_CUSTOMER_FIELDS = 'id,email,first_name,last_name,*addresses'

/**
 * The signed-in customer on checkout, for their email and saved addresses, see `CheckoutContact` and
 * `CheckoutSavedAddress`. `null` for a guest. The page waits for `loaded`, so the first step renders on the server
 * with the customer's addresses, and the components it fills read the same data without waiting.
 *
 * Unlike the account's pages, a token the backend refuses doesn't send the visitor to sign in: checkout doesn't need an
 * account. The token is removed, `expired` says so, and the shopper goes on as a guest with the same cart, which
 * Medusa completes without a token. A cart that was already the customer's still places the order in their account.
 * Any other failure, like the backend not answering, shows no saved address
 */
export const useCheckoutCustomer = () => {
  const medusa = useMedusa()
  const { signedIn } = useCustomerSession()
  const expired = useState('checkout:session-expired', () => false)

  const request = useAsyncData('customer:checkout', async (): Promise<HttpTypes.StoreCustomer | null> => {
    if (!signedIn.value) return null

    try {
      const { customer } = await medusa.store.customer.retrieve({ fields: CHECKOUT_CUSTOMER_FIELDS })

      expired.value = false

      return customer
    } catch (error) {
      if (isUnauthorized(error)) {
        expired.value = true
        medusa.client.clearToken()
      }

      return null
    }
  }, { default: () => null, watch: [signedIn] })

  return {
    customer: request.data,
    /** The backend refused the token, which was removed: the shopper goes on as a guest */
    expired,
    /** Resolves once the customer has been read, for the page to wait for */
    loaded: Promise.resolve(request).then(() => {})
  }
}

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
