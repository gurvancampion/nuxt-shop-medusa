/**
 * Adds the Stripe provider to every region, next to the providers each region
 * already has, when Stripe's keys are in the environment. The demo stack runs
 * it on every start, after seeding, so it also applies to a database seeded
 * before the keys were added.
 *
 *   medusa exec ./src/scripts/enable-stripe.ts
 *
 * `medusa-config.ts` loads the provider only when `STRIPE_API_KEY` is set.
 * Without it this does nothing, and Medusa marks the provider disabled on start
 * if it was loaded before: the storefront then offers the manual provider
 * alone. Regions keep their link to Stripe, which takes effect again once the
 * key is back.
 *
 * A region's list of providers is replaced as a whole when it changes, so the
 * list sent keeps every provider the region has, like the manual one. Regions
 * that already have Stripe are left alone, so a later start changes nothing.
 * It also adds Stripe to a region created later in the admin, or one it was
 * removed from: remove the key to keep Stripe off.
 */
import type { ExecArgs } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import { updateRegionsWorkflow } from '@medusajs/medusa/core-flows'

/** The id Medusa gives the provider registered with the id `stripe`, see `medusa-config.ts` */
const STRIPE_PROVIDER_ID = 'pp_stripe_stripe'

export default async function enableStripe({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  if (!process.env.STRIPE_API_KEY) {
    logger.info('No STRIPE_API_KEY: the regions offer the manual payment provider only.')
    return
  }

  const [provider] = await container.resolve(Modules.PAYMENT).listPaymentProviders({ id: STRIPE_PROVIDER_ID, is_enabled: true })

  if (!provider) {
    throw new Error(`STRIPE_API_KEY is set but the ${STRIPE_PROVIDER_ID} payment provider isn't loaded: check the payment module in medusa-config.ts.`)
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    logger.warn('No STRIPE_WEBHOOK_SECRET: Stripe\'s webhook events are refused, so an order paid in a tab closed before it returned is not created. See api/README.md.')
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: regions } = await query.graph({ entity: 'region', fields: ['id', 'name', 'payment_providers.id'] })

  const missing = regions
    .map(region => ({
      id: region.id as string,
      name: region.name as string,
      providers: (region.payment_providers ?? []).map(provider => provider!.id as string)
    }))
    .filter(region => !region.providers.includes(STRIPE_PROVIDER_ID))

  for (const region of missing) {
    await updateRegionsWorkflow(container).run({
      input: { selector: { id: region.id }, update: { payment_providers: [...region.providers, STRIPE_PROVIDER_ID] } }
    })
  }

  logger.info(missing.length
    ? `Stripe added to the regions ${missing.map(region => region.name).join(', ')}.`
    : `Stripe is already enabled on every region (${regions.length}).`)
}
