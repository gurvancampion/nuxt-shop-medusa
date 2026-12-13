export const PAGE_FRAGMENT = `#graphql
  fragment PageFields on Page {
    id
    title
    handle
    bodySummary
    seo {
      title
      description
    }
  }
`
