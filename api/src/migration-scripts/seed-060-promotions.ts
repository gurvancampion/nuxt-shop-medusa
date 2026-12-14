/**
 * Demo seed, step 6: one promotion code and one automatic promotion, so the
 * storefront's cart can show a code, an automatic discount and both together.
 *
 * - `WELCOME10`, a code: 10% off the items of any cart, in every currency
 * - `ACCESSORIES15`, automatic: 15% off the items of the `accessories`
 *   category, applied by Medusa to every cart that holds one
 *
 * Both are percentages, so they need no amount per currency and apply in every
 * region. The automatic one leaves the demo customer's order alone: it holds
 * tees and a hoodie, no accessory. Product cards and pages never show
 * promotions, only the cart and checkout totals do.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 */
import type { CreatePromotionDTO, MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { createPromotionsWorkflow } from '@medusajs/medusa/core-flows'

import { warnDemoOnly } from '../lib/demo-seed'

/** The category the automatic promotion targets, see src/lib/demo-catalog.ts */
const AUTOMATIC_CATEGORY = 'accessories'

const promotions = (categoryId: string): (CreatePromotionDTO & { code: string })[] => [
  {
    code: 'WELCOME10',
    type: 'standard',
    status: 'active',
    application_method: {
      type: 'percentage',
      target_type: 'order',
      allocation: 'across',
      value: 10
    }
  },
  {
    code: 'ACCESSORIES15',
    type: 'standard',
    status: 'active',
    is_automatic: true,
    application_method: {
      type: 'percentage',
      target_type: 'items',
      allocation: 'across',
      value: 15,
      target_rules: [{
        attribute: 'items.product.categories.id',
        operator: 'in',
        values: [categoryId]
      }]
    }
  }
]

export default async function seedPromotions({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'promotions')

  const { data: [category] } = await query.graph({
    entity: 'product_category',
    fields: ['id'],
    filters: { handle: AUTOMATIC_CATEGORY }
  })

  if (!category) {
    throw new Error(`The "${AUTOMATIC_CATEGORY}" category is missing: run the earlier seed scripts first.`)
  }

  const wanted = promotions(category.id)

  // Each promotion is created on its own, so a run that stopped halfway, or a promotion made by hand with the same code,
  // is left as it is and only the missing ones are created
  const { data: existing } = await query.graph({
    entity: 'promotion',
    fields: ['code'],
    filters: { code: wanted.map(promotion => promotion.code) }
  })

  const taken = new Set(existing.map(promotion => promotion.code))
  const created: string[] = []

  for (const promotion of wanted) {
    if (taken.has(promotion.code)) {
      logger.warn(`The promotion ${promotion.code} already exists, it is left as it is.`)
      continue
    }

    await createPromotionsWorkflow(container).run({ input: { promotionsData: [promotion] } })
    created.push(promotion.code)
  }

  if (created.length) logger.info(`Seeded the promotions ${created.join(' and ')}.`)
}
