import { gql } from '@shopify/hydrogen'

// Added to the collections of the predictive search. The search shows a square thumbnail, where a landscape image only
// shows its middle, so it takes the portrait image of the home hero when there is one, see the README
export const PREDICTIVE_SEARCH_COLLECTION_FRAGMENT = gql(`#graphql
  fragment PredictiveSearchCollectionFragment on Collection {
    portraitImage: metafield(namespace: "custom", key: "portrait_image") {
      reference {
        ... on MediaImage {
          image {
            url
            altText
          }
        }
      }
    }
  }
`)
