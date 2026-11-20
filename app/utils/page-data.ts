import type { LocationQuery } from 'vue-router'
import type { ProductFilter } from '#shopify/storefront'

import { getSelectedProductOptions, normalizeCollectionSearch, parseCollectionParams } from '@shopify/hydrogen'
import { parseURL } from 'ufo'

// The queries of the product and collection pages. `plugins/prefetch.client.ts` runs the same ones as soon as a visitor
// points at a link, so the page reads them from the browser cache of `useStorefront()` instead of waiting on Shopify.
// That cache is keyed by the query and its variables, so both sides have to build them here

type Storefront = ReturnType<typeof useStorefront>
type Localization = LocalizationParams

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

// The variables of `PRODUCT_QUERY` for a product URL, with the options its query selects
export const productVariables = (handle: string, query: LocationQuery, localization: Localization) => ({
  handle,
  selectedOptions: getSelectedProductOptions({ searchParams: toSearchParams(query) }),
  ...localization
})

export const productRecommendationsVariables = (handle: string, localization: Localization) => ({
  handle,
  ...localization
})

// The filters, sort and cursor of a collection URL, as `loadCollection` and `loadAllProducts` read them
export const collectionSearch = (fullPath: string) => normalizeCollectionSearch(parseURL(fullPath).search)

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

// Every collection of the store, which the collection tabs sort into departments and types
export const STORE_COLLECTIONS_QUERY = `#graphql
  query FetchStoreCollections($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collections(first: 50) {
      nodes {
        handle
        title
      }
    }
  }
`

export const loadCollection = async (storefront: Storefront, options: {
  handle: string
  type?: string
  search: string
  perPage: number
  localization: Localization
}) => {
  const { handle, type, search, perPage, localization } = options

  const params = new URLSearchParams(search)
  const { filters, sortKey, reverse } = parseCollectionParams(params)
  const before = params.get('before')

  const fetchPage = (page: { first?: number, last?: number, after?: string, before?: string }) => storefront.request(`#graphql
    query FetchCollection(
      $handle: String!,
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $sortKey: ProductCollectionSortKeys,
      $reverse: Boolean,
      $filters: [ProductFilter!],
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      localization {
        country {
          currency {
            isoCode
          }
        }
      }
      collection(handle: $handle) {
        ...CollectionFields
        products(
          first: $first,
          last: $last,
          after: $after,
          before: $before,
          sortKey: $sortKey,
          reverse: $reverse,
          filters: $filters
        ) {
          ...ProductConnectionFields
          edges {
            node {
              tags
            }
          }
          filters {
            ...FilterFields
          }
        }
      }
    }
  `, {
    variables: {
      handle,
      ...page,
      sortKey,
      reverse,
      filters: [...filters as ProductFilter[], ...(type ? [{ tag: type }] : [])],
      ...localization
    },
    cache: 'long'
  })

  let { data } = await fetchPage(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined })

  // Stores without a tag filter in Search & Discovery, like mock.shop, ignore the type and return the whole collection.
  // A type is then picked from up to 250 products at once, so the count and the pages match what is shown.
  let clientFiltered = false

  if (type && data?.collection && !data.collection.products.filters.some(filter => filter.id === 'filter.p.tag')) {
    ;({ data } = await fetchPage({ first: 250 }))
    clientFiltered = true
  }

  const collection = data?.collection

  if (collection && clientFiltered) {
    collection.products.edges = collection.products.edges.filter(({ node }) => node.tags.includes(type!))
    collection.products.pageInfo = { ...collection.products.pageInfo, hasNextPage: false, hasPreviousPage: false }
  }

  return {
    dataSearch: search,
    currencyCode: data?.localization.country.currency.isoCode,
    collection,
    clientFiltered
  }
}

export const loadAllProducts = async (storefront: Storefront, options: {
  search: string
  perPage: number
  localization: Localization
}) => {
  const { search, perPage, localization } = options

  const params = new URLSearchParams(search)
  const { sortKey, reverse } = parseCollectionParams(params)
  const before = params.get('before')
  const sortable = sortKey === 'PRICE' || sortKey === 'TITLE'

  const { data } = await storefront.request(`#graphql
    query FetchAllProducts(
      $first: Int,
      $last: Int,
      $after: String,
      $before: String,
      $sortKey: ProductSortKeys,
      $reverse: Boolean,
      $language: LanguageCode,
      $country: CountryCode
    )
    @inContext(language: $language, country: $country) {
      products(
        first: $first,
        last: $last,
        after: $after,
        before: $before,
        sortKey: $sortKey,
        reverse: $reverse
      ) {
        ...ProductConnectionFields
      }
    }
  `, {
    variables: {
      ...(before ? { last: perPage, before } : { first: perPage, after: params.get('after') ?? undefined }),
      sortKey: sortable ? sortKey : 'BEST_SELLING',
      reverse: sortable && reverse,
      ...localization
    },
    cache: 'long'
  })

  return {
    dataSearch: search,
    products: data?.products
  }
}

// The tags behind the type tabs of a department, see `useDepartmentTags`
export const loadDepartmentTags = async (storefront: Storefront, handle: string, localization: Localization) => {
  const variables = { handle, ...localization }

  const { data } = await storefront.request(`#graphql
    query FetchDepartmentFilters($handle: String!, $language: LanguageCode, $country: CountryCode)
    @inContext(language: $language, country: $country) {
      collection(handle: $handle) {
        products(first: 1) {
          filters {
            id
            values {
              input
            }
          }
        }
      }
    }
  `, { variables, cache: 'long' })

  const tagFilter = data?.collection?.products.filters.find(filter => filter.id === 'filter.p.tag')

  if (tagFilter) return tagFilter.values.flatMap(item => (JSON.parse(String(item.input)) as { tag?: string }).tag ?? [])

  const { data: tagged } = await storefront.request(`#graphql
    query FetchDepartmentTags($handle: String!, $language: LanguageCode, $country: CountryCode)
    @inContext(language: $language, country: $country) {
      collection(handle: $handle) {
        products(first: 250) {
          nodes {
            tags
          }
        }
      }
    }
  `, { variables, cache: 'long' })

  return [...new Set(tagged?.collection?.products.nodes.flatMap(product => product.tags))]
}
