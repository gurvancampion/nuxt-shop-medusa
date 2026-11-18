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

export {}
