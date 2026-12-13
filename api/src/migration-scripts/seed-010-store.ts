/**
 * Demo seed, step 1: the store, its currencies and locales, the storefront's
 * sales channel and its publishable key.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 *
 * Based on the seed of Medusa's starter (https://github.com/medusajs/dtc-starter),
 * Copyright (c) 2022 Medusa, MIT License: see THIRD_PARTY_NOTICES.md.
 */
import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import {
  createApiKeysWorkflow,
  createSalesChannelsWorkflow,
  createStoresWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  updateStoresWorkflow
} from '@medusajs/medusa/core-flows'

import { assertNotSeeded, DEMO_PUBLISHABLE_KEY_TITLE, DEMO_SALES_CHANNEL_NAME, warnDemoOnly } from '../lib/demo-seed'

export default async function seedStore({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'store')

  const { data: existingChannels } = await query.graph({
    entity: 'sales_channel',
    fields: ['id'],
    filters: { name: DEMO_SALES_CHANNEL_NAME }
  })
  assertNotSeeded(existingChannels.length > 0, 'store')

  const { result: [salesChannel] } = await createSalesChannelsWorkflow(container).run({
    input: {
      salesChannelsData: [{
        name: DEMO_SALES_CHANNEL_NAME,
        description: 'The storefront of the demo'
      }]
    }
  })

  const { result: [publishableKey] } = await createApiKeysWorkflow(container).run({
    input: {
      api_keys: [{
        title: DEMO_PUBLISHABLE_KEY_TITLE,
        type: 'publishable',
        created_by: ''
      }]
    }
  })

  await linkSalesChannelsToApiKeyWorkflow(container).run({
    input: { id: publishableKey!.id, add: [salesChannel!.id] }
  })

  const store = {
    name: 'Nuxt Shop',
    supported_currencies: [
      { currency_code: 'usd', is_default: true },
      { currency_code: 'eur' },
      { currency_code: 'gbp' }
    ],
    // English is the language of the source text; French comes from translations
    supported_locales: [
      { locale_code: 'en-US' },
      { locale_code: 'fr-FR' }
    ],
    default_sales_channel_id: salesChannel!.id
  }

  // Medusa creates a default store on its first server start, so there is
  // usually none yet when this runs. Update it if there is one.
  const [existing] = await container.resolve(Modules.STORE).listStores({}, { take: 1 })

  if (existing) {
    await updateStoresWorkflow(container).run({
      input: { selector: { id: existing.id }, update: store }
    })
  } else {
    await createStoresWorkflow(container).run({ input: { stores: [store] } })
  }

  logger.info('Seeded the store, its sales channel and its publishable key.')
}
