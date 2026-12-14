import type { HttpTypes } from '@medusajs/types'

/** The most products the tool reads, the search route's most hits for one query, and the most it answers with */
const DISCOUNTS_READ = 100
const DISCOUNTS_SHOWN = 30

/**
 * A WebMCP tool on every page that lists the store's discounted products. A product card only gives the lowest price,
 * and a collection page only shows its first products, so an agent couldn't tell what is on sale
 */
export const useDiscountsTool = () => {
  const nuxtApp = useNuxtApp()
  const market = useMarket()
  const localePath = useLocalePath()
  const { locale } = useI18n()

  useAgentTool(defineAgentTool({
    name: 'list_discounts',
    description: 'List the products on sale in the store, with their price before and after the discount. Use when the user asks about discounts, deals, sales or promotions.',
    annotations: { readOnlyHint: true },
    async execute() {
      if (!hasBackend(nuxtApp)) throw new Error('The store could not be read.')

      const client = nuxtApp.$catalog
      const { currencyCode, regionId, countryCode } = market.value

      // The products the search index flags on sale in the market's currency, newest first like the listings
      const [result] = await searchProducts(client, [{
        entity: 'product',
        filters: { [listingFilterFields(market.value).onSale]: true },
        pagination: { take: DISCOUNTS_READ, order: listingOrder('collection-default', currencyCode) },
        search_options: { count: 'exact' }
      }])

      const ids = result?.hits.map(hit => hit.id) ?? []

      if (!ids.length) return 'No product is on sale right now.'

      // Their variants' prices in the market, which the index doesn't hold
      const { products } = await client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
        query: {
          id: ids,
          limit: ids.length,
          region_id: regionId,
          country_code: countryCode,
          fields: 'id,handle,title,variants.calculated_price,variants.inventory_quantity,variants.manage_inventory,variants.allow_backorder'
        }
      })

      const byId = new Map(products.map(product => [product.id, product]))
      const money = (amount: number) => formatMoney(amount, currencyCode, locale.value)

      // Each variant against its own price before the discount, so a cheaper variant at full price doesn't read as
      // discounted. A product the index flags that is no longer discounted, or no longer listed, is left out
      const discounted = ids.flatMap((id) => {
        const product = byId.get(id)
        const variants = product?.variants ?? []
        const onSale = variants.flatMap((variant) => {
          const price = variantPrice(variant)

          return price && isDiscounted(price) ? [{ variant, price }] : []
        })

        if (!product || !onSale.length) return []

        const cheapest = onSale.reduce((lowest, entry) => entry.price.amount < lowest.price.amount ? entry : lowest)
        const deepest = Math.max(...onSale.map(entry => discountPercentage(entry.price)))

        return [{
          title: product.title,
          path: localePath(`/products/${product.handle}`),
          price: `${onSale.length > 1 ? 'from ' : ''}${money(cheapest.price.amount)}`,
          compareAtPrice: money(cheapest.price.originalAmount),
          discount: `${onSale.length > 1 ? 'up to ' : ''}${deepest}%`,
          ...onSale.length < variants.length && { variantsOnSale: `${onSale.length} of ${variants.length}` },
          available: onSale.some(entry => isVariantPurchasable(entry.variant))
        }]
      })

      if (!discounted.length) return 'No product is on sale right now.'

      const total = Math.max(result?.metadata.count ?? 0, discounted.length)

      // The newest ones first, enough to answer without filling the conversation
      return total > DISCOUNTS_SHOWN ? { total, products: discounted.slice(0, DISCOUNTS_SHOWN) } : { products: discounted }
    }
  }))
}
