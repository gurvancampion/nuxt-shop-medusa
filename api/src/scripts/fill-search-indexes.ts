/**
 * Fills the search indexes that need it, and waits until they are filled. The
 * demo stack runs it on every start, after `medusa db:migrate` and before the
 * publishable key is written, so the storefront never finds an empty index.
 *
 *   medusa exec ./src/scripts/fill-search-indexes.ts
 *
 * `db:migrate` creates the indexes but leaves them empty: Medusa fills them in
 * the background once the server has started. This runs the same plan the
 * server would (an index never filled, emptied, left half-filled by a failed
 * run, or rebuilt for a changed definition) and does nothing when every index
 * is already filled, so a later start costs one quick check. The server's own
 * check then finds nothing left to do.
 */
import type { ExecArgs, Logger, RemoteQueryFunction, SearchTypes } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'

import { SEARCH_CURRENCIES, SEARCH_LOCALES } from '../lib/search-index'

/**
 * The seed plan of the Search Module at v2.23.2. It is what the module runs on
 * application start, without waiting for it; it has no public method yet.
 */
interface SearchModuleSeedPlan {
  createSeedPlan_: () => Promise<{ index: string, reason: string }[]>
  executeSeedPlan_: (plan: { index: string, reason: string }[]) => Promise<void>
}

export default async function fillSearchIndexes({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const searchModule = container.resolve<SearchTypes.ISearchModuleService & Partial<SearchModuleSeedPlan>>(Modules.SEARCH)

  if (typeof searchModule.createSeedPlan_ !== 'function' || typeof searchModule.executeSeedPlan_ !== 'function') {
    throw new Error('This Medusa version has no seed plan on its Search Module: update src/scripts/fill-search-indexes.ts.')
  }

  await warnAboutMissingFields(query, logger)

  const plan = await searchModule.createSeedPlan_()
  if (!plan.length) {
    logger.info('Search indexes are already filled.')
    return
  }

  logger.info(`Filling search indexes: ${plan.map(({ index, reason }) => `${index} (${reason})`).join(', ')}`)
  await searchModule.executeSeedPlan_(plan)

  const failed = (await searchModule.listIndexes()).filter(index => index.status !== 'ready')
  if (failed.length) {
    throw new Error(`Search indexes not filled: ${failed.map(({ name, status }) => `${name} (${status})`).join(', ')}`)
  }

  logger.info('Search indexes are filled.')
}

/**
 * The product index has fields for a fixed list of currencies and locales. A
 * region currency or store locale the index lacks can't be searched, filtered
 * or sorted on in that market.
 */
async function warnAboutMissingFields(query: Pick<RemoteQueryFunction, 'graph'>, logger: Logger) {
  const [{ data: regions }, { data: stores }] = await Promise.all([
    query.graph({ entity: 'region', fields: ['currency_code'] }),
    query.graph({ entity: 'store', fields: ['supported_locales.locale_code'] })
  ])

  const currencies = regions.map(region => region.currency_code.toLowerCase())
  const locales = stores.flatMap(store => (store.supported_locales ?? []).map(locale => locale!.locale_code))

  const missing = [...new Set([
    ...currencies.filter(currency => !SEARCH_CURRENCIES.includes(currency)),
    ...locales.filter(locale => !SEARCH_LOCALES.includes(locale))
  ])]

  if (missing.length) {
    logger.warn(`The product search index has no fields for ${missing.join(', ')}. Add them in src/lib/search-index.ts.`)
  }
}
