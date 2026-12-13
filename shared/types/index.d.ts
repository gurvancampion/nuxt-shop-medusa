import type { Market } from './market'
import type { MedusaClient } from '../utils/medusa'
import type { CustomerTokenStorage } from '../utils/customer-token'

declare module 'nuxt/schema' {
  interface AppConfig {
    store: {
      shopName: string

      /** The Medusa store locale of a language, like `{ fr: 'fr-CA' }` */
      locales: Partial<Record<string, string>>

      collection: {
        perPage: number
        /** Merchandising collections kept out of the category tabs, like Featured */
        hidden: string[]
      }
    }
  }
}

declare module 'h3' {
  interface H3EventContext {
    /** A page the CDN caches for every visitor, see `server/plugins/cache.ts` */
    cached?: boolean
    /** The market of the request, from its URL or the market cookie, see `server/plugins/market.ts` */
    market?: Market
    /** The request's Medusa client, see `server/utils/medusa.ts` */
    medusa?: MedusaClient
    /** The customer's token, kept in the token cookie, see `server/utils/customer-token.ts` */
    customerToken?: CustomerTokenStorage
  }
}

export {}
