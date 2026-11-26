export const COLLECTION_FRAGMENT = `#graphql
  fragment CollectionFields on Collection {
    id
    title
    handle
    description
    image {
      ...ImageFields
    }
    seo {
      description
      title
    }
  }
`
