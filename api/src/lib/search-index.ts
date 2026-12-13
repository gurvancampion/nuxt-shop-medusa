/**
 * The currencies and locales the product search index (src/search/product.ts)
 * has fields for: the currencies of the store's regions and the store's
 * locales. A store that adds either must add it here. The index is then
 * rebuilt on the next start, and the storefront can be rebuilt for the new
 * market.
 */
export const SEARCH_CURRENCIES = ['usd', 'eur', 'gbp']
export const SEARCH_LOCALES = ['en-US', 'fr-FR']

/** `fr-FR` becomes `fr_fr` in field names */
export const localeKey = (locale: string) => locale.toLowerCase().replace(/-/g, '_')
