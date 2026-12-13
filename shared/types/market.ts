/**
 * A country and language the store sells in, with its own URL prefix like `/fr-fr`. `modules/markets.ts` makes one per
 * country of every Medusa region and language of the store's locales when the storefront is built
 */
export interface Market {
  /** The i18n locale code and URL prefix, `<language>-<country>` like `fr-be` */
  code: string
  /** Its language, like `fr`, the name of its file in `i18n/locales` */
  language: string
  /** Its country, as Medusa's lower case ISO 3166-1 code like `be`, for tax-inclusive prices and the cart */
  countryCode: string
  /** The Medusa region that holds the country, for prices. Missing when the storefront was built without a backend */
  regionId?: string
  /** The region's currency, in lower case like `eur` */
  currencyCode: string
  /**
   * The store locale of its language, like `fr-FR`, for translated text. Missing when the store has no locale. The
   * `store.locales` app config can map a language to another store locale
   */
  storeLocale?: string
}
