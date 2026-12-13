import type { ProductFilter } from '#shopify/storefront'

import { normalizeCollectionSearch, parseCollectionParams } from '@shopify/hydrogen'
import { parseURL } from 'ufo'

// The queries of the collection pages and the variables they're sent with

type Storefront = ReturnType<typeof useStorefront>
type Localization = LocalizationParams

// The filters, sort and cursor of a collection URL, as `loadCollection` and `loadAllProducts` read them
export const collectionSearch = (fullPath: string) => normalizeCollectionSearch(parseURL(fullPath).search)

// The store's collections and categories (`STORE_COLLECTIONS_QUERY`) and the types of a department (`loadDepartmentTags`)
// are ported to Medusa in `shared/utils/catalog.ts`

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
