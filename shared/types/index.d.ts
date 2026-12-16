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
    /** Runs the request's catalog requests a few at a time, see `server/utils/medusa.ts` */
    catalogQueue?: <T>(task: () => Promise<T>) => Promise<T>
    /** What the markdown pages a request renders share, see `server/utils/agent-source.ts` */
    agentPages?: {
      /** Each value read once per request, like a market's catalog */
      memo: Map<string, Promise<unknown>>
      /** Whether a page was rendered with less than its page shows */
      degraded: boolean
      /** Whether the pages are rendered for the server's cache, rather than for this response, see `llms-full.txt` */
      rendering: boolean
      /** Aborts the request's backend reads when the whole response is given up */
      signal?: AbortSignal
    }
    /**
     * The page of a collection listing its markdown version rendered, when its canonical URL keeps it: a later page in
     * the listing's default order without filters, see `server/plugins/twin-canonical.ts`
     */
    twinCanonicalPage?: number
  }
}

export {}
