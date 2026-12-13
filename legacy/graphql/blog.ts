export const ARTICLE_FRAGMENT = `#graphql
  fragment ArticleFields on Article {
    id
    title
    handle
    excerpt
    publishedAt
    seo {
      title
      description
    }
  }
`
