import type { HttpTypes } from '@medusajs/types'

// What a product card shows, read from Medusa's Store API, and the price, sale and stock rules the catalog shares with
// the product page. Plain functions on Medusa's own types, so the server routes can use them too

/** A price in the market's currency, in major units like `12.5` for €12.50, see `formatMoney` */
export interface ProductPrice {
  /** The calculated price: the region's price, or a price list's sale price when it is lower, see `variantPrice` */
  amount: number
  /** The price before a sale price list, the same as `amount` when there is no sale */
  originalAmount: number
  /** In lower case, like `eur` */
  currencyCode: string
}

/** Everything a product card shows, kept small since every card goes in the page's payload */
export interface ProductCard {
  id: string
  handle: string
  title: string
  /** The product's thumbnail, else its first image */
  image?: string
  /** Another view of the product, shown on hover, see `productHoverImage` */
  hoverImage?: string
  /** The price of its cheapest variant, see `cardVariant`. Missing when no variant has a price in the market */
  price?: ProductPrice
  /** Whether its variants have different prices, so the price reads "From" */
  priceRange: boolean
  /** Whether it can be bought in the market, see `productAvailability` */
  availability: ProductAvailability
  /** Whether the shopper has options to choose, like a size, before adding it to the cart */
  choosable: boolean
  /**
   * Its only variant, set only when it can be bought: quick add puts it in the cart without opening the chooser. Missing
   * when the product has several variants, none, or one that can't be bought, so quick add opens the chooser when the
   * product is `available` without it, and offers nothing otherwise
   */
  variantId?: string
}

/**
 * The fields of `GET /store/products` that `toProductCard` reads, in the `fields` parameter. They replace the route's
 * defaults, so a card loads nothing more. The request also needs the market's `region_id` and `country_code` for
 * `calculated_price`, and the store locale for translated text, which the client sends.
 * - The `id` of options and option values is what Medusa translates them by: without it they stay in the default language
 * - Variant images only come back as `*variants.images`, `variants.images.id` returns nothing
 * - `variants.inventory_quantity` is computed for the publishable key's sales channel, and only for variants that manage
 *   their inventory
 */
export const PRODUCT_CARD_FIELDS = [
  'id',
  'handle',
  'title',
  'thumbnail',
  'images.id',
  'images.url',
  'options.id',
  'options.title',
  'options.values.id',
  'options.values.value',
  'variants.id',
  'variants.calculated_price',
  'variants.inventory_quantity',
  'variants.manage_inventory',
  'variants.allow_backorder',
  '*variants.images'
].join(',')

type Variant = Pick<HttpTypes.StoreProductVariant, 'calculated_price' | 'manage_inventory' | 'allow_backorder' | 'inventory_quantity'>

/**
 * The calculated price of a variant in the market it was requested in, `undefined` when it has none there: Medusa then
 * refuses to add it to a cart.
 * The amounts are Medusa's `calculated_amount` and `original_amount`, each with or without tax as its price was set. When
 * one includes tax and the other doesn't, like a sale price with a region rule in a tax-inclusive region on a base
 * price without one, both are taken with tax, so the crossed-out price compares like with like
 */
export const variantPrice = (variant?: Pick<Variant, 'calculated_price'> | null): ProductPrice | undefined => {
  const price = variant?.calculated_price

  if (typeof price?.calculated_amount !== 'number' || !price.currency_code) return

  const mixed = !!price.is_calculated_price_tax_inclusive !== !!price.is_original_price_tax_inclusive
  const amount = mixed && typeof price.calculated_amount_with_tax === 'number' ? price.calculated_amount_with_tax : price.calculated_amount
  const original = mixed ? price.original_amount_with_tax : price.original_amount

  return {
    amount,
    originalAmount: typeof original === 'number' ? original : amount,
    currencyCode: price.currency_code
  }
}

/** On sale: a price list made the calculated price lower than the original one */
export const isDiscounted = (price?: ProductPrice | null) => !!price && price.originalAmount > price.amount

export const discountPercentage = (price?: ProductPrice | null) => {
  if (!price || !isDiscounted(price)) return 0

  return Math.round(((price.originalAmount - price.amount) / price.originalAmount) * 100)
}

/**
 * Whether a variant is in stock: it doesn't track its stock, it takes orders when out of stock, or it has some left in
 * the publishable key's sales channel. Without `inventory_quantity` in the request, a tracked variant counts as out of
 * stock
 */
export const isVariantInStock = (variant: Variant) =>
  !variant.manage_inventory || !!variant.allow_backorder || (variant.inventory_quantity ?? 0) > 0

/**
 * Whether a variant can be bought in the market it was requested in: it has a price there and it is in stock. The one
 * rule of the cards, the product page and quick add
 */
export const isVariantPurchasable = (variant: Variant) => !!variantPrice(variant) && isVariantInStock(variant)

/**
 * Whether a product can be bought in a market:
 * - `available`: at least one variant is purchasable, see `isVariantPurchasable`
 * - `sold-out`: some variants have a price in the market, none is in stock. The card shows the price and "Sold out"
 * - `unavailable`: no variant has a price in the market, or the product has no variant. The card shows "Unavailable"
 *   and no price. It stays in lists, like in the search index, which lists it without price fields in that currency
 */
export type ProductAvailability = 'available' | 'sold-out' | 'unavailable'

export const productAvailability = (product: { variants?: Variant[] | null }): ProductAvailability => {
  const priced = (product.variants ?? []).filter(variant => variantPrice(variant))

  if (!priced.length) return 'unavailable'

  return priced.some(isVariantInStock) ? 'available' : 'sold-out'
}

/** A variant that tracks its stock and has only a few left, which the product page says */
export const isLowStock = (variant?: Variant | null, threshold = 5) => {
  if (!variant?.manage_inventory || variant.allow_backorder) return false

  const quantity = variant.inventory_quantity ?? 0

  return quantity > 0 && quantity <= threshold
}

/**
 * The variant whose price a card shows: the cheapest, and on a tie a discounted one. The search index sorts by the same
 * lowest price and flags a product on sale when that price is discounted, so a card shows a crossed-out price exactly
 * when the product is listed under "on sale". Stock plays no part, like in the index
 */
export const cardVariant = <T extends Pick<Variant, 'calculated_price'>>(variants?: T[] | null) => {
  let best: { variant: T, price: ProductPrice } | undefined

  for (const variant of variants ?? []) {
    const price = variantPrice(variant)
    if (!price) continue

    if (!best || price.amount < best.price.amount || (price.amount === best.price.amount && isDiscounted(price) && !isDiscounted(best.price))) {
      best = { variant, price }
    }
  }

  return best
}

/** Whether a product's variants have different prices in the market */
export const hasPriceRange = (product: { variants?: Pick<Variant, 'calculated_price'>[] | null }) =>
  new Set((product.variants ?? []).flatMap(variant => variantPrice(variant)?.amount ?? [])).size > 1

// Shared by the images and `useWarmImage()`, so an image loaded ahead of time is the candidate the page picks
export const PRODUCT_IMAGE_SIZES = 'xs:100vw sm:100vw md:100vw lg:70vw xl:70vw 2xl:70vw'

// The width a product card's image takes once the page's padding and the grid's gaps are taken out: two columns up to
// lg, then four in the collections, the home page, the search and the error page, no wider than the container from 2xl
// The cards ask for 1x, 2x and 3x candidates of these, so a 3x phone doesn't get the 2x image of a wider breakpoint
export const PRODUCT_CARD_IMAGE_SIZES = 'xs:42vw sm:46vw md:47vw lg:23vw 2xl:340px'

/** The image a card shows: the product's thumbnail, else its first image */
export const productCardImage = (product: Pick<HttpTypes.StoreProduct, 'thumbnail' | 'images'>) =>
  product.thumbnail ?? product.images?.[0]?.url ?? undefined

/**
 * The next view of the same variant, such as its back, that a product card shows on hover. A variant's `images` are its
 * own images, like the ones of its colour, and the product's images that no variant has, so the next image shown with
 * the variant that shows the card's image. Never the image of another colour
 */
export const productHoverImage = (product: Pick<HttpTypes.StoreProduct, 'thumbnail' | 'images' | 'variants'>) => {
  const image = productCardImage(product)
  const variant = product.variants?.find(variant => variant.images?.some(view => view.url === image))
  const views = new Set((variant?.images ?? product.images ?? []).map(view => view.id))

  return product.images?.find(view => views.has(view.id) && view.url !== image)?.url
}

/** What a card shows of a product requested with `PRODUCT_CARD_FIELDS` */
export const toProductCard = (product: HttpTypes.StoreProduct): ProductCard => {
  const variants = product.variants ?? []
  const cheapest = cardVariant(variants)
  const availability = productAvailability(product)

  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    image: productCardImage(product),
    hoverImage: productHoverImage(product),
    price: cheapest?.price,
    priceRange: hasPriceRange(product),
    availability,
    choosable: !!product.options?.some(option => (option.values?.length ?? 0) > 1),
    variantId: variants.length === 1 && availability === 'available' ? variants[0]!.id : undefined
  }
}
