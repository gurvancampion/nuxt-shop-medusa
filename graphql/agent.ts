export const AGENT_PRODUCT_LIST_FRAGMENT = `#graphql
  fragment AgentProductListFields on Product {
    handle
    title
    availableForSale
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
      maxVariantPrice {
        amount
        currencyCode
      }
    }
  }
`
