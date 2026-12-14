import type { Market } from './market'
import type { FilterFacetLimits } from '../utils/filters'
import type { CatalogClient, MedusaClient } from '../utils/medusa'
import type { CustomerTokenStorage } from '../utils/customer-token'

declare module 'nuxt/schema' {
  interface AppConfig {
    store: {
      shopName: string

      /** The Medusa store locale of a language, like `{ fr: 'fr-CA' }` */
      locales: Partial<Record<string, string>>

      collection: {
        perPage: number
        /** Categories kept out of the types, like a merchandising category, see `catalogSections` */
        hidden: string[]
        /** The handle of the collection the home page's product row shows, see `useFeaturedProducts` */
        featured: string
      }

      filters: {
        /** The limit of each value facet, see `FilterFacetLimits` */
        facets: FilterFacetLimits
        /** Option values listed first, in this order, in the filters, see `useFilterGroups` */
        valueOrder: string[]
      }

      /** The colour of a colour option's value, by its name, see `useSwatch` */
      swatches: Record<string, string>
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
    /** The request's catalog client, without the customer, see `server/utils/medusa.ts` */
    catalog?: CatalogClient
    /** The customer's token, kept in the token cookie, see `server/utils/customer-token.ts` */
    customerToken?: CustomerTokenStorage
  }
}

export {}
