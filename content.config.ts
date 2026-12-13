import { defineCollection, defineContentConfig } from '@nuxt/content'
import { menusSchema } from './shared/menus'

// The content of the store, files in `content/` read with Nuxt Content when the storefront is built
export default defineContentConfig({
  collections: {
    // The header and footer menus, see `shared/menus.ts` for their shape and `useMenu()` for how they're shown
    menus: defineCollection({
      type: 'data',
      source: 'menus.yml',
      schema: menusSchema
    })
  }
})
