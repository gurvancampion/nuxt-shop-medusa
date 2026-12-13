import type { Market } from '../types/market'

import { defaultMarket, markets } from '#markets'

const byCode = new Map(markets.map(market => [market.code, market]))

/** The market of a locale code like `fr-be`, or `undefined` when the store has no such market */
export const findMarket = (code?: string | null) => code ? byCode.get(code.toLowerCase()) : undefined

/**
 * The market of a locale code, or the default market, with the store locale its language is mapped to in the
 * `store.locales` app config, like `{ fr: 'fr-CA' }`
 */
export const resolveMarket = (code: string | null | undefined, storeLocales?: Partial<Record<string, string>>): Market => {
  const market = findMarket(code) ?? defaultMarket
  const storeLocale = storeLocales?.[market.language]

  return storeLocale ? { ...market, storeLocale } : market
}
