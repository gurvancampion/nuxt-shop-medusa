// The queries of the mega menu panels, which `prefetchMegaMenu` also sends before a panel opens

type Storefront = ReturnType<typeof useStorefront>

export const MEGA_MENU_PRODUCTS_QUERY = `#graphql
  query MegaMenuProducts($handle: String!, $all: Boolean!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collection(handle: $handle) @skip(if: $all) {
      title
      products(first: 6) {
        nodes {
          ...MegaMenuProductFields
        }
      }
    }
    products(first: 6, sortKey: BEST_SELLING) @include(if: $all) {
      nodes {
        ...MegaMenuProductFields
      }
    }
    collections(first: 12) {
      nodes {
        handle
        title
      }
    }
  }

  fragment MegaMenuProductFields on Product {
    id
    handle
    title
    images(first: 2) {
      edges {
        node {
          id
          ...ImageFields
        }
      }
    }
    options(first: 250) {
      optionValues {
        variant: firstSelectableVariant {
          image {
            id
          }
        }
      }
    }
    priceRange {
      minVariantPrice {
        ...PriceFields
      }
      maxVariantPrice {
        ...PriceFields
      }
    }
  }
`

export const MEGA_MENU_COLLECTIONS_QUERY = `#graphql
  query MegaMenuCollections($language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    collections(first: 12) {
      nodes {
        id
        handle
        title
        image {
          ...ImageFields
        }
      }
    }
  }
`

export const MEGA_MENU_ARTICLES_QUERY = `#graphql
  query MegaMenuArticles($handle: String!, $language: LanguageCode, $country: CountryCode)
  @inContext(language: $language, country: $country) {
    blog(handle: $handle) {
      articles(first: 3, sortKey: PUBLISHED_AT, reverse: true) {
        nodes {
          id
          handle
          title
          excerpt
          publishedAt
        }
      }
    }
  }
`

export const megaMenuProductsVariables = (item: MenuItem, localization: LocalizationParams) => ({
  handle: item.handle ?? 'all',
  all: item.kind === 'products',
  ...localization
})

export const megaMenuArticlesVariables = (item: MenuItem, localization: LocalizationParams) => ({
  handle: item.handle ?? '',
  ...localization
})

/**
 * Loads the code and the data of every panel. The Storefront client keeps the responses in memory, so a panel that opens
 * later gets its data from there instead of waiting for Shopify
 */
export const prefetchMegaMenu = (storefront: Storefront, items: MenuItem[], localization: LocalizationParams) => {
  const departments = departmentHandles(items)

  const tasks = items.flatMap((item): Promise<unknown>[] => {
    switch (item.kind) {
      case 'products':
      case 'collection':
        return [
          import('~/components/app/mega-menu/Products.vue'),
          storefront.request(MEGA_MENU_PRODUCTS_QUERY, { variables: megaMenuProductsVariables(item, localization), cache: 'long' }),
          // Like the panel, a department without sub-items lists the types its products are tagged with
          ...item.kind === 'collection' && item.handle && !item.children.length && departments.has(item.handle)
            ? [loadDepartmentTags(storefront, item.handle, localization)]
            : []
        ]
      case 'collections':
        return [
          import('~/components/app/mega-menu/Collections.vue'),
          storefront.request(MEGA_MENU_COLLECTIONS_QUERY, { variables: { ...localization }, cache: 'long' })
        ]
      case 'blog':
        return [
          import('~/components/app/mega-menu/Articles.vue'),
          storefront.request(MEGA_MENU_ARTICLES_QUERY, { variables: megaMenuArticlesVariables(item, localization), cache: 'long' })
        ]
      default:
        return item.children.length ? [import('~/components/app/mega-menu/Links.vue')] : []
    }
  })

  // A panel that fails here sends its query again when it opens
  return Promise.allSettled(tasks)
}
