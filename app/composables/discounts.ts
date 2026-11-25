import { formatMoney } from '@shopify/hydrogen'

/**
 * A WebMCP tool on every page that lists the store's discounted products. Shopify's tools give only the current price,
 * and a collection page only shows its first products, so an agent couldn't tell what is on sale
 */
export const useDiscountsTool = () => {
  const storefront = useStorefront()
  const { params: localization } = useLocalization()
  const localePath = useLocalePath()
  const { locale } = useI18n()

  useAgentTool(defineAgentTool({
    name: 'list_discounts',
    description: 'List the products on sale in the store, with their price before and after the discount. Use when the user asks about discounts, deals, sales or promotions.',
    annotations: { readOnlyHint: true },
    async execute() {
      // The 250 best sellers, the most a page of the Storefront API holds
      const { data } = await storefront.request(`#graphql
        query AgentDiscountedProducts($language: LanguageCode, $country: CountryCode)
        @inContext(language: $language, country: $country) {
          products(first: 250, sortKey: BEST_SELLING) {
            nodes {
              ...AgentProductListFields
              variants(first: 50) {
                nodes {
                  availableForSale
                  price {
                    amount
                    currencyCode
                  }
                  compareAtPrice {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        }
      `, {
        variables: localization.value,
        cache: 'short'
      })

      if (!data) throw new Error('The store could not be read.')

      const money = (value: { amount: string, currencyCode: string }) => formatMoney(value, { locale: locale.value }).toString()

      // Each variant against its own price before the discount. Shopify's compare-at range leaves out the variants that
      // have none, so a cheaper variant at full price would read as discounted
      const products = data.products.nodes.flatMap((product) => {
        const variants = product.variants.nodes
        const onSale = variants.filter(variant => isDiscounted(variant.price, variant.compareAtPrice))

        if (!onSale.length) return []

        const cheapest = onSale.reduce((lowest, variant) => Number(variant.price.amount) < Number(lowest.price.amount) ? variant : lowest)
        const deepest = Math.max(...onSale.map(variant => discountPercentage(variant.price, variant.compareAtPrice)))

        return [{
          title: product.title,
          path: localePath(`/products/${product.handle}`),
          price: `${onSale.length > 1 ? 'from ' : ''}${money(cheapest.price)}`,
          compareAtPrice: money(cheapest.compareAtPrice!),
          discount: `${onSale.length > 1 ? 'up to ' : ''}${deepest}%`,
          ...onSale.length < variants.length && { variantsOnSale: `${onSale.length} of ${variants.length}` },
          available: onSale.some(variant => variant.availableForSale)
        }]
      })

      if (!products.length) return 'No product is on sale right now.'

      // The best selling ones first, enough to answer without filling the conversation
      return products.length > 30 ? { total: products.length, products: products.slice(0, 30) } : { products }
    }
  }))
}
