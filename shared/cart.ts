import { gql } from '@shopify/hydrogen'

// Added to every cart query and mutation. A discount on products comes back here, not on the line it applies to
export const CART_FRAGMENT = gql(`#graphql
  fragment CartFragment on Cart {
    discountAllocations {
      discountedAmount {
        amount
        currencyCode
      }
      ... on CartCodeDiscountAllocation {
        code
      }
      ... on CartAutomaticDiscountAllocation {
        title
      }
      ... on CartCustomDiscountAllocation {
        title
      }
    }
  }
`)
