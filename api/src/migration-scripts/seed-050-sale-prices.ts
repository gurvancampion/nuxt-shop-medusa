/**
 * Demo seed, step 5: a sale price list. The products listed with a `sale`
 * price in src/lib/demo-catalog.ts get a calculated price below their original
 * price, which the storefront shows as a crossed-out price.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 */
import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, PriceListStatus } from '@medusajs/framework/utils'
import { createPriceListsWorkflow } from '@medusajs/medusa/core-flows'

import { PRODUCTS } from '../lib/demo-catalog'
import { warnDemoOnly } from '../lib/demo-seed'

export default async function seedSalePrices({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'sale prices')

  const onSale = PRODUCTS.filter(product => product.sale)

  const { data: products } = await query.graph({
    entity: 'product',
    fields: ['handle', 'variants.id'],
    filters: { handle: onSale.map(product => product.handle) }
  })

  const prices = products.flatMap((product) => {
    const sale = onSale.find(({ handle }) => handle === product.handle)!.sale!

    return product.variants.flatMap(variant => Object.entries(sale).map(([currency_code, amount]) => ({
      variant_id: variant.id,
      currency_code,
      amount
    })))
  })

  await createPriceListsWorkflow(container).run({
    input: {
      price_lists_data: [{
        title: 'Seasonal Sale',
        description: 'Reduced prices on a few products of the demo catalog.',
        // A price list is of type `sale` unless told otherwise
        status: PriceListStatus.ACTIVE,
        prices
      }]
    }
  })

  logger.info(`Seeded a sale price list for ${products.length} products.`)
}
