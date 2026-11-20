declare module 'nuxt/schema' {
  interface AppConfig {
    shopify: {
      shopName: string
      version: string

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
  }
}

export {}
