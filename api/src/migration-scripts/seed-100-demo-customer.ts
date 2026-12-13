/**
 * Demo seed: a demo customer with a saved address and one past order, so the
 * storefront's account pages have something to show. See `api/README.md` for
 * the credentials.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 *
 * The order goes through Medusa's own workflows, as a shopper's would: a cart
 * with two items, a shipping method and a payment with the manual provider,
 * completed into an order. The payment is then captured and the items
 * fulfilled and shipped, so the order shows as paid and shipped.
 */
import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import {
  addShippingMethodToCartWorkflow,
  capturePaymentWorkflow,
  completeCartWorkflow,
  createCartWorkflow,
  createCustomerAccountWorkflow,
  createCustomerAddressesWorkflow,
  createOrderFulfillmentWorkflow,
  createOrderShipmentWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow
} from '@medusajs/medusa/core-flows'

import { assertNotSeeded, getDemoSalesChannel, warnDemoOnly } from '../lib/demo-seed'

/** A made-up shopper. The street is fictional and the phone number is in a range kept for fiction */
const CUSTOMER = {
  email: 'robin@example.com',
  password: 'supersecret',
  first_name: 'Robin',
  last_name: 'Fairweather'
}

const ADDRESS = {
  first_name: CUSTOMER.first_name,
  last_name: CUSTOMER.last_name,
  address_1: '18 Orchard Lane',
  address_2: 'Apartment 4B',
  city: 'Portland',
  // Medusa stores the province as a lower-case ISO 3166-2 code
  province: 'us-or',
  postal_code: '97205',
  country_code: 'us',
  phone: '+1 555 010 0123'
}

/** The region of the address, the default market's */
const REGION_NAME = 'United States'

/** Two products of the demo catalog, by handle and variant title, with plenty of stock */
const ITEMS = [
  { handle: 'classic-tee', variant: 'M', quantity: 2 },
  { handle: 'everyday-hoodie', variant: 'M / Black', quantity: 1 }
]

const SHIPPING_OPTION_NAME = 'Standard Shipping'

/** Marks what this script created, so a later attempt can tell an earlier one from a shopper's own account */
const SEED_METADATA = { demo_seed: true }

export default async function seedDemoCustomer({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'demo customer')

  // A database seeded before this script existed may already hold an account with this email, made by hand. It is
  // left as it is. An account this script made means an earlier attempt stopped halfway
  const { data: existingCustomers } = await query.graph({
    entity: 'customer',
    fields: ['id', 'metadata'],
    filters: { email: CUSTOMER.email }
  })

  const auth = container.resolve(Modules.AUTH)
  const existingIdentities = await auth.listProviderIdentities({ entity_id: CUSTOMER.email, provider: 'emailpass' })

  assertNotSeeded(existingCustomers.some(customer => customer.metadata?.demo_seed === true), 'demo customer')

  if (existingCustomers.length || existingIdentities.length) {
    logger.warn(`Skipping the demo customer: an account for ${CUSTOMER.email} already exists and is left as it is.`)
    return
  }

  const salesChannel = await getDemoSalesChannel(container)

  const { data: [region] } = await query.graph({
    entity: 'region',
    fields: ['id'],
    filters: { name: REGION_NAME }
  })

  const { data: products } = await query.graph({
    entity: 'product',
    fields: ['handle', 'variants.id', 'variants.title'],
    filters: { handle: ITEMS.map(item => item.handle) }
  })

  const { data: [shippingOption] } = await query.graph({
    entity: 'shipping_option',
    fields: ['id', 'service_zone.name'],
    filters: { name: SHIPPING_OPTION_NAME, service_zone: { name: REGION_NAME } }
  })

  const items = ITEMS.map(({ handle, variant, quantity }) => {
    const id = products.find(product => product.handle === handle)?.variants?.find(item => item?.title === variant)?.id

    return id && { variant_id: id, quantity }
  })

  if (!region || !shippingOption || !items.every(item => !!item)) {
    throw new Error(`The demo customer's order needs the "${REGION_NAME}" region, its "${SHIPPING_OPTION_NAME}" and the demo products: run the earlier seed scripts first.`)
  }

  // The account, as registering on the storefront makes it: an email and password identity, then its customer
  const { authIdentity, error } = await auth.register('emailpass', {
    body: { email: CUSTOMER.email, password: CUSTOMER.password }
  })

  if (error || !authIdentity) {
    throw new Error(`Could not register the demo customer: ${error}`)
  }

  const { result: customer } = await createCustomerAccountWorkflow(container).run({
    input: {
      authIdentityId: authIdentity.id,
      customerData: {
        email: CUSTOMER.email,
        first_name: CUSTOMER.first_name,
        last_name: CUSTOMER.last_name,
        metadata: SEED_METADATA
      }
    }
  })

  // The saved address, the default for both shipping and billing
  await createCustomerAddressesWorkflow(container).run({
    input: {
      addresses: [{
        ...ADDRESS,
        customer_id: customer.id,
        is_default_shipping: true,
        is_default_billing: true
      }]
    }
  })

  // The past order: a cart checked out with the manual payment provider
  const { result: cart } = await createCartWorkflow(container).run({
    input: {
      region_id: region.id,
      sales_channel_id: salesChannel.id,
      customer_id: customer.id,
      email: CUSTOMER.email,
      currency_code: 'usd',
      items,
      shipping_address: ADDRESS,
      billing_address: ADDRESS,
      metadata: SEED_METADATA
    }
  })

  await addShippingMethodToCartWorkflow(container).run({
    input: { cart_id: cart.id, options: [{ id: shippingOption.id }] }
  })

  await createPaymentCollectionForCartWorkflow(container).run({
    input: { cart_id: cart.id }
  })

  const { data: [{ payment_collection: paymentCollection }] } = await query.graph({
    entity: 'cart',
    fields: ['payment_collection.id'],
    filters: { id: cart.id }
  })

  await createPaymentSessionsWorkflow(container).run({
    input: { payment_collection_id: paymentCollection!.id, provider_id: 'pp_system_default', customer_id: customer.id }
  })

  const { result: { id: orderId } } = await completeCartWorkflow(container).run({
    input: { id: cart.id }
  })

  const { data: [order] } = await query.graph({
    entity: 'order',
    fields: ['id', 'display_id', 'items.id', 'items.quantity', 'payment_collections.payments.id'],
    filters: { id: orderId }
  })

  // Paid
  for (const payment of order!.payment_collections?.flatMap(collection => collection?.payments ?? []) ?? []) {
    await capturePaymentWorkflow(container).run({ input: { payment_id: payment!.id } })
  }

  // Shipped: one fulfillment with every item, from the demo warehouse
  const orderItems = (order!.items ?? []).map(item => ({ id: item!.id, quantity: item!.quantity }))

  const { result: fulfillment } = await createOrderFulfillmentWorkflow(container).run({
    input: { order_id: order!.id, items: orderItems }
  })

  await createOrderShipmentWorkflow(container).run({
    input: { order_id: order!.id, fulfillment_id: fulfillment.id, items: orderItems }
  })

  logger.info(`Seeded the demo customer ${CUSTOMER.email}, with a saved address and order #${order!.display_id}.`)
}
