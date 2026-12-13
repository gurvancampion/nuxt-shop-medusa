// The parts of the original `app/utils/product.ts` that only the product page uses. The card's price, sale and stock
// helpers moved to `shared/utils/product.ts`

// The recommendations of a product page, two columns beside the buy panel from lg and three from xl
export const PRODUCT_RECOMMENDATION_IMAGE_SIZES = 'xs:42vw sm:46vw md:47vw lg:30vw xl:25vw 2xl:27vw'

export const mediaUrl = (item: MediaFieldsFragment) => item.__typename === 'MediaImage'
  ? item.image?.url
  : item.previewImage?.url
