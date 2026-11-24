import type { MoneyV2 } from '#shopify/storefront'

export const isDiscounted = (price: MoneyV2, compareAtPrice?: MoneyV2 | null): compareAtPrice is MoneyV2 => {
  if (!price || !compareAtPrice) return false

  return Number(compareAtPrice.amount) > Number(price.amount)
}

export const discountPercentage = (price: MoneyV2, compareAtPrice?: MoneyV2 | null) => {
  if (!isDiscounted(price, compareAtPrice)) return 0

  const current = Number(price.amount)
  const original = Number(compareAtPrice.amount)

  return Math.round(((original - current) / original) * 100)
}

export const hasPriceRange = (product: ProductFieldsFragment) => {
  const { minVariantPrice, maxVariantPrice } = product.priceRange

  return Number(minVariantPrice.amount) !== Number(maxVariantPrice.amount)
}

export const displayPrice = (product: ProductFieldsFragment, variant?: ProductVariantFieldsFragment) => {
  if (variant && !hasPriceRange(product)) return variant.price

  return product.priceRange.minVariantPrice
}

export const displayCompareAtPrice = (product: ProductFieldsFragment, variant?: ProductVariantFieldsFragment) => {
  if (variant && !hasPriceRange(product)) return variant.compareAtPrice

  const compareAt = product.compareAtPriceRange?.minVariantPrice

  return isDiscounted(product.priceRange.minVariantPrice, compareAt) ? compareAt : undefined
}

export const isSoldOut = (product: ProductFieldsFragment) => !product.availableForSale

export const isLowStock = (variant?: ProductVariantFieldsFragment, threshold = 5) => {
  if (!variant) return false

  const quantity = variant.quantityAvailable

  if (quantity === null || quantity === undefined || quantity < 0) return false

  return variant.availableForSale && quantity > 0 && quantity <= threshold
}

// Shared by the images and `useWarmImage()`, so an image loaded ahead of time is the candidate the page picks
export const PRODUCT_IMAGE_SIZES = 'xs:100vw sm:100vw md:100vw lg:70vw xl:70vw 2xl:70vw'

// The width a product card's image takes once the page's padding and the grid's gaps are taken out: two columns up to
// lg, then four in the collections, the home page, the search and the error page, no wider than the container from 2xl
// The cards ask for 1x, 2x and 3x candidates of these, so a 3x phone doesn't get the 2x image of a wider breakpoint
export const PRODUCT_CARD_IMAGE_SIZES = 'xs:42vw sm:46vw md:47vw lg:23vw 2xl:340px'
// The recommendations of a product page, two columns beside the buy panel from lg and three from xl
export const PRODUCT_RECOMMENDATION_IMAGE_SIZES = 'xs:42vw sm:46vw md:47vw lg:30vw xl:25vw 2xl:27vw'

// The next view of the same color, such as its back, that a product card shows on hover. Stores group images by color
// and each color's variants point at the first image of its group, so an image a variant points at is another color
export const productHoverImage = <T extends ImageFieldsFragment & { id?: string | null }>(product: {
  images: { edges: { node: T }[] }
  options: { optionValues: { variant?: { image?: { id?: string | null } | null } | null }[] }[]
}) => {
  const next = product.images.edges[1]?.node
  if (!next) return

  const colorImages = product.options.flatMap(option => option.optionValues.map(value => value.variant?.image?.id))

  return colorImages.includes(next.id) ? undefined : next
}

export const mediaUrl = (item: MediaFieldsFragment) => item.__typename === 'MediaImage'
  ? item.image?.url
  : item.previewImage?.url
