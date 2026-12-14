import type { BadgeProps } from '@nuxt/ui'
import type { HttpTypes } from '@medusajs/types'
import type { MaybeRefOrGetter } from 'vue'

import { markets } from '#markets'

/** Every payment status Medusa gives an order, see `getLastPaymentStatus` in `@medusajs/core-flows` */
export const orderPaymentColors: Record<HttpTypes.StoreOrder['payment_status'], BadgeProps['color']> = {
  captured: 'success',
  authorized: 'warning',
  partially_authorized: 'warning',
  partially_captured: 'warning',
  awaiting: 'warning',
  requires_action: 'warning',
  not_paid: 'neutral',
  partially_refunded: 'neutral',
  refunded: 'neutral',
  canceled: 'error'
}

/** Every fulfillment status Medusa gives an order, see `getLastFulfillmentStatus` in `@medusajs/core-flows` */
export const orderFulfillmentColors: Record<HttpTypes.StoreOrder['fulfillment_status'], BadgeProps['color']> = {
  delivered: 'success',
  shipped: 'success',
  partially_delivered: 'warning',
  partially_shipped: 'warning',
  fulfilled: 'warning',
  partially_fulfilled: 'warning',
  not_fulfilled: 'neutral',
  canceled: 'error'
}

/**
 * The fields of an order the order view shows, see `AccountOrderView`. The same list works for one order by id,
 * `GET /store/orders/:id`, which anyone with the id can read, and for the signed-in customer's own orders,
 * `GET /store/orders`. Both routes drop a field they don't allow instead of failing, so each one here is allowed by both.
 * The statuses are computed by Medusa, from the payments and fulfillments, which `*items.detail` makes exact for an
 * order shipped in parts. The totals, the promotions, and the adjustments and tax lines of the items and the shipping
 * methods are what `cartSummary` reads, so the order's summary follows the same rule as its cart's. Neither route gives
 * `discount_subtotal`: the discount before tax is `discount_total` minus `discount_tax_total`
 */
export const ORDER_FIELDS = [
  'id',
  'display_id',
  'custom_display_id',
  'status',
  'created_at',
  'email',
  'currency_code',
  'total',
  'item_subtotal',
  'item_total',
  'original_item_total',
  'shipping_subtotal',
  'shipping_total',
  'original_shipping_total',
  'tax_total',
  'discount_total',
  'discount_tax_total',
  'credit_line_total',
  'payment_status',
  'fulfillment_status',
  'promotions.id',
  'promotions.code',
  'promotions.is_automatic',
  '*items',
  '*items.detail',
  '*items.adjustments',
  '*items.tax_lines',
  '*shipping_address',
  '*billing_address',
  '*shipping_methods',
  '*shipping_methods.adjustments',
  '*shipping_methods.tax_lines'
].join(',')

/** The fields of an order in the order list, see `AccountOrder` */
export const ORDER_LIST_FIELDS = [
  'id',
  'display_id',
  'custom_display_id',
  'created_at',
  'currency_code',
  'total',
  'payment_status',
  'fulfillment_status',
  '*items',
  '*items.detail'
].join(',')

/** Orders on each page of the order list */
export const ORDERS_PER_PAGE = 10

/** An order's number as the customer knows it, like `#12` */
export const orderNumber = (order: Pick<HttpTypes.StoreOrder, 'display_id' | 'custom_display_id'>) =>
  order.custom_display_id || `#${order.display_id}`

/**
 * The countries an address can be in, as lower-case ISO codes: those of every region the store sells in, or of one
 * region, like a cart's. They come from the markets the storefront was built with, so they need no request
 */
export const useAddressCountries = (regionId?: MaybeRefOrGetter<string | undefined>) => computed(() => {
  const region = toValue(regionId)

  return [...new Set(markets
    .filter(market => !region || market.regionId === region)
    .map(market => market.countryCode))]
})

/** A change to the signed-in customer, see `useAccount` */
export type AccountAction = 'profile' | 'save:new' | `save:${string}` | `default:${string}` | `delete:${string}`

/**
 * Changes to the signed-in customer: their name and their addresses. Each answer holds the customer with their
 * addresses, which replaces the `customer` data, so the account's greeting and address list follow without another
 * request. A 401 sends the visitor to sign in, any other failure shows a toast. One change runs at a time: `loading`
 * says whether one is running, `isPending` which one, like `default:<address id>`, for the button acted on
 */
export const useAccount = () => {
  const medusa = useMedusa()
  const { expire } = useCustomerSession()
  const { data: customer } = useNuxtData<HttpTypes.StoreCustomer>('customer')
  const toast = useToast()
  const { t } = useI18n()

  const pending = useState<AccountAction | undefined>('account-pending', () => undefined)
  const loading = computed(() => !!pending.value)
  const isPending = (action: AccountAction) => pending.value === action

  // The customer once changed, or nothing once the visitor has been told what failed
  const mutate = async (
    action: AccountAction,
    run: () => Promise<HttpTypes.StoreCustomer>,
    messages: { success?: string, error: string }
  ): Promise<HttpTypes.StoreCustomer | undefined> => {
    if (pending.value) return

    pending.value = action

    try {
      const updated = await run()

      customer.value = updated

      if (messages.success) toast.add({ title: t(messages.success), color: 'success' })

      return updated
    } catch (error) {
      if (isUnauthorized(error)) {
        await expire()

        return
      }

      toast.add({ title: t(messages.error), description: t('account.toast.error.tryAgain'), color: 'error' })
    } finally {
      pending.value = undefined
    }
  }

  const updateProfile = (profile: Pick<HttpTypes.StoreUpdateCustomer, 'first_name' | 'last_name'>) => mutate(
    'profile',
    () => medusa.store.customer.update(profile).then(answer => answer.customer),
    // The profile shows its own status line on success
    { error: 'account.profile.toast.error' }
  )

  /** Saves a new address, and makes it the default for shipping and billing with `isDefault` */
  const createAddress = (address: AddressOutput, isDefault?: boolean) => mutate(
    'save:new',
    () => medusa.store.customer.createAddress({ ...address, ...defaultFlags(isDefault) }).then(answer => answer.customer),
    { success: 'account.addresses.toast.created', error: 'account.addresses.toast.error' }
  )

  /** Changes a saved address, and makes it the default with `isDefault`. Leaving it out keeps the address's flags */
  const updateAddress = (id: string, address: AddressOutput | undefined, isDefault?: boolean) => mutate(
    address ? `save:${id}` : `default:${id}`,
    () => medusa.store.customer.updateAddress(id, { ...address, ...defaultFlags(isDefault) }).then(answer => answer.customer),
    { success: 'account.addresses.toast.updated', error: 'account.addresses.toast.error' }
  )

  /** Medusa takes the flags off the customer's previous default addresses */
  const setDefaultAddress = (id: string) => updateAddress(id, undefined, true)

  /** A deleted default address leaves the customer without one: Medusa doesn't pick another */
  const deleteAddress = (id: string) => mutate(
    `delete:${id}`,
    () => medusa.store.customer.deleteAddress(id).then(answer => answer.parent!),
    { success: 'account.addresses.toast.deleted', error: 'account.addresses.toast.error' }
  )

  return {
    loading,
    isPending,

    updateProfile,
    createAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress
  }
}

// The account has one default address, Medusa a default for shipping and one for billing: setting the default sets
// both. Nothing is sent otherwise, so a default set elsewhere, like in the admin, stays
const defaultFlags = (isDefault?: boolean) => isDefault ? { is_default_shipping: true, is_default_billing: true } : {}

/** Whether a saved address is the default for shipping and billing, or only for one of them */
export const addressDefault = (address: Pick<HttpTypes.StoreCustomerAddress, 'is_default_shipping' | 'is_default_billing'>) =>
  address.is_default_shipping && address.is_default_billing
    ? 'both'
    : address.is_default_shipping ? 'shipping' : address.is_default_billing ? 'billing' : undefined
