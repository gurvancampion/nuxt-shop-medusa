// The queries of the product page and the variables they're sent with

export const PRODUCT_QUERY = `#graphql
  query FetchProduct($handle: String, $selectedOptions: [SelectedOptionInput!], $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    product(handle: $handle) {
      ...ProductFormFields
      vendor
      productType
      description
      tags
      collections(first: 50) {
        nodes {
          handle
          title
        }
      }
      seo {
        title
        description
      }
    }
  }
`

// The related products under the page and the ones the store pairs with it in Search & Discovery, beside the add to cart
// button, in one request
export const PRODUCT_RECOMMENDATIONS_QUERY = `#graphql
  query FetchProductRecommendations($handle: String!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    productRecommendations(productHandle: $handle) {
      ...ProductFields
    }
    complementary: productRecommendations(productHandle: $handle, intent: COMPLEMENTARY) {
      ...ProductFields
    }
  }
`
