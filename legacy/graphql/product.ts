// The product page's `ProductVariantFields`, `MediaFields`, `ProductOptionFields` and `ProductFormFields` are ported to
// Medusa as `PRODUCT_PAGE_FIELDS` and `toProductDetail` in `shared/utils/product-data.ts`, their option state as
// `createProductForm` in `app/utils/product-form.ts`

// The product card's `ProductFields` and `ProductConnectionFields` are ported to Medusa as `PRODUCT_CARD_FIELDS` in
// `shared/utils/product.ts`

export const FILTER_FRAGMENT = `#graphql
  fragment FilterFields on Filter {
    id
    label
    type
    values {
      count
      id
      label
      input
      swatch {
        color
      }
    }
  }
`
