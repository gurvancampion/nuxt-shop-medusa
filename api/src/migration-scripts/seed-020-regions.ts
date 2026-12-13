/**
 * Demo seed, step 2: regions, tax regions, the warehouse and two shipping
 * options per region.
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
  createRegionsWorkflow,
  createShippingOptionsWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateStoresWorkflow
} from '@medusajs/medusa/core-flows'

import { assertNotSeeded, DEMO_STOCK_LOCATION_NAME, getDemoSalesChannel, warnDemoOnly } from '../lib/demo-seed'

/**
 * Each region has its own currency, its own service zone and its own shipping
 * prices. Europe holds several countries. The first region is the default.
 */
const REGIONS = [
  {
    name: 'United States',
    currency_code: 'usd',
    countries: ['us'],
    shipping: { standard: 5, express: 15 }
  },
  {
    name: 'Europe',
    currency_code: 'eur',
    countries: ['fr', 'de', 'es', 'it', 'nl', 'be'],
    shipping: { standard: 5, express: 15 }
  },
  {
    name: 'United Kingdom',
    currency_code: 'gbp',
    countries: ['gb'],
    shipping: { standard: 4, express: 12 }
  }
]

export default async function seedRegions({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const fulfillmentModule = container.resolve(Modules.FULFILLMENT)
  warnDemoOnly(logger, 'regions')

  const { data: existingRegions } = await query.graph({ entity: 'region', fields: ['id'] })
  assertNotSeeded(existingRegions.length > 0, 'regions')

  const salesChannel = await getDemoSalesChannel(container)

  const { result: regions } = await createRegionsWorkflow(container).run({
    input: {
      regions: REGIONS.map(({ name, currency_code, countries }) => ({
        name,
        currency_code,
        countries,
        // Medusa's built-in manual provider, shown by the storefront as a test payment
        payment_providers: ['pp_system_default']
      }))
    }
  })

  const regionId = (name: string) => regions.find(region => region.name === name)!.id

  const [store] = await container.resolve(Modules.STORE).listStores({}, { take: 1 })
  await updateStoresWorkflow(container).run({
    input: { selector: { id: store!.id }, update: { default_region_id: regionId(REGIONS[0]!.name) } }
  })

  await createTaxRegionsWorkflow(container).run({
    input: REGIONS.flatMap(({ countries }) => countries.map(country_code => ({
      country_code,
      provider_id: 'tp_system'
    })))
  })

  const { result: [stockLocation] } = await createStockLocationsWorkflow(container).run({
    input: {
      locations: [{
        name: DEMO_STOCK_LOCATION_NAME,
        address: { address_1: '', city: 'Amsterdam', country_code: 'NL' }
      }]
    }
  })

  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation!.id },
    [Modules.FULFILLMENT]: { fulfillment_provider_id: 'manual_manual' }
  })

  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: { id: stockLocation!.id, add: [salesChannel.id] }
  })

  // Medusa's own migration scripts create the default shipping profile
  const { data: [shippingProfile] } = await query.graph({
    entity: 'shipping_profile',
    fields: ['id'],
    filters: { type: 'default' }
  })

  const fulfillmentSet = await fulfillmentModule.createFulfillmentSets({
    name: `${DEMO_STOCK_LOCATION_NAME} delivery`,
    type: 'shipping',
    service_zones: REGIONS.map(({ name, countries }) => ({
      name,
      geo_zones: countries.map(country_code => ({ type: 'country' as const, country_code }))
    }))
  })

  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation!.id },
    [Modules.FULFILLMENT]: { fulfillment_set_id: fulfillmentSet.id }
  })

  const rules = [
    { attribute: 'enabled_in_store', value: 'true', operator: 'eq' as const },
    { attribute: 'is_return', value: 'false', operator: 'eq' as const }
  ]

  await createShippingOptionsWorkflow(container).run({
    input: REGIONS.flatMap(({ name, currency_code, shipping }) => {
      const serviceZone = fulfillmentSet.service_zones.find(zone => zone.name === name)!
      const region_id = regionId(name)

      return [
        {
          name: 'Standard Shipping',
          type: { label: 'Standard', description: 'Delivered in 3 to 5 business days.', code: 'standard' },
          amount: shipping.standard
        },
        {
          name: 'Express Shipping',
          type: { label: 'Express', description: 'Delivered in 1 to 2 business days.', code: 'express' },
          amount: shipping.express
        }
      ].map(({ name, type, amount }) => ({
        name,
        type,
        price_type: 'flat' as const,
        provider_id: 'manual_manual',
        service_zone_id: serviceZone.id,
        shipping_profile_id: shippingProfile!.id,
        prices: [
          { currency_code, amount },
          { region_id, amount }
        ],
        rules
      }))
    })
  })

  logger.info(`Seeded ${regions.length} regions with their shipping options.`)
}
