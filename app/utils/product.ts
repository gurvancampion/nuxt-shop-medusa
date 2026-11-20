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

export const hasSellingPlans = (product: ProductFormFieldsFragment) =>
  flattenConnection(product.sellingPlanGroups).length > 0

export const isLowStock = (variant?: ProductVariantFieldsFragment, threshold = 5) => {
  if (!variant) return false

  const quantity = variant.quantityAvailable

  if (quantity === null || quantity === undefined || quantity < 0) return false

  return variant.availableForSale && quantity > 0 && quantity <= threshold
}

// Shared with `plugins/prefetch.client.ts`, which loads the same image candidates ahead of a click
export const PRODUCT_IMAGE_SIZES = 'xs:100vw sm:100vw md:100vw lg:70vw xl:70vw 2xl:70vw'
export const PRODUCT_CARD_IMAGE_SIZES = 'xs:50vw md:50vw lg:25vw'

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
