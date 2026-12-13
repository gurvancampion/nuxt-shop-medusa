import type { Config } from '@medusajs/js-sdk'

import Medusa from '@medusajs/js-sdk'

/** The Medusa JS SDK client. Its store methods return Medusa's own response types, see `HttpTypes` in `@medusajs/types` */
export type MedusaClient = Medusa

/** Where the customer's token is kept between requests, see `createMedusaClient` */
export type MedusaTokenStorage = NonNullable<NonNullable<Config['auth']>['storage']>

export interface MedusaClientOptions {
  /** The backend's URL, like `http://localhost:9000` */
  baseUrl: string
  /** The publishable key, which selects the sales channel of every store request */
  publishableKey?: string
  /**
   * The store locale to send with every request, like `fr-FR`, read again for each one. The SDK's own `setLocale`
   * only works in the browser, where it keeps the locale in `localStorage` for every tab, so the locale goes in the
   * `x-medusa-locale` header instead, on the server and in the browser
   */
  locale?: () => string | undefined
  /**
   * Where the customer's token is kept. Without it the client keeps no token, and every request is anonymous. Its
   * `setItem` and `removeItem` must write before they return: the SDK calls them without waiting after registration,
   * sign-in and sign-out. `getItem` may be async, the SDK waits for it before each request
   */
  storage?: MedusaTokenStorage
}

/**
 * A client that never sends the customer's token, for catalog reads: products, prices, collections, categories and the
 * search route. Medusa adds a signed-in customer's groups to the pricing context, so a customer group's price list would
 * change the prices of that customer only. The catalog's prices depend on the market alone instead, like on the cached
 * pages and in the search index. The catalog loaders only take this type, see `shared/utils/catalog.ts`
 */
export type CatalogClient = MedusaClient & { readonly __catalog: true }

/** The client of the catalog reads, without a customer, see `CatalogClient` */
export const createCatalogClient = (options: Omit<MedusaClientOptions, 'storage'>) =>
  createMedusaClient(options) as CatalogClient

/**
 * The only place the SDK is constructed: `app/plugins/medusa.ts` makes the customer's and the catalog's for each page,
 * `server/utils/medusa.ts` the same for each server request and `modules/markets.ts` one for the build
 */
export const createMedusaClient = ({ baseUrl, publishableKey, locale, storage }: MedusaClientOptions): MedusaClient => new Medusa({
  baseUrl,
  publishableKey,
  // The SDK reads its headers for each request, a getter keeps the header on the current market. `null` removes the
  // header, including a locale the SDK may find in `localStorage`
  globalHeaders: {
    get 'x-medusa-locale'() {
      return locale?.() || null
    }
  },
  auth: {
    type: 'jwt',
    jwtTokenStorageMethod: storage ? 'custom' : 'nostore',
    storage
  }
})
