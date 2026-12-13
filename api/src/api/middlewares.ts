/**
 * Opens `POST /store/search` to the product index (src/search/product.ts) and
 * to nothing else: any other index name answers 404, like an index that does
 * not exist.
 *
 * Medusa narrows every product query to published products of the
 * publishable key's sales channels, because the index declares `status` and
 * `sales_channel_ids` as filterable.
 */
import { configureStoreSearch, defineMiddlewares } from '@medusajs/framework/http'

export default defineMiddlewares({
  routes: [
    {
      matcher: '/store/search',
      method: ['POST'],
      middlewares: [
        configureStoreSearch({ allowed_indexes: { product: true } })
      ]
    }
  ]
})
