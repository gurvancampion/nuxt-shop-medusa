import type { HttpTypes } from '@medusajs/types'
import type { Market } from '../types/market'
import type { CatalogRequestOptions } from './catalog'
import type { CatalogClient } from './medusa'
import type { ProductCard, ProductPrice } from './product'

// One product as the product page and the choose options modal read it from Medusa's Store API, and the products shown
// next to it. Plain functions on the catalog client, so the server routes can load a product the same way, like its
// markdown page

/**
 * The fields of `GET /store/products` that `toProductDetail` reads: the card's, see `PRODUCT_CARD_FIELDS`, and the
 * page's own. The request also needs the market's `region_id` and `country_code` for `calculated_price`, and its store
 * locale for translated text, which the client sends.
 * - `*options.values` adds the rank of each value, which orders them like the admin does, sizes in size order. The
 *   values come back translated since their `id` is among the fields
 * - `variants.options` link each variant to its option values by id
 * - `*categories` is the only way the Store API returns a product's categories: `categories.id` and the like come back
 *   empty. They come translated, with their parent, which tells departments and types apart, see `productSections`
 * - Medusa has no vendor: the details show the type and the material instead
 */
export const PRODUCT_PAGE_FIELDS = [
  PRODUCT_CARD_FIELDS,
  'description',
  'material',
  'images.rank',
  '*options.values',
  'variants.title',
  'variants.options.id',
  'variants.options.value',
  'collection.id',
  'collection.handle',
  'collection.title',
  '*categories'
].join(',')

/** An image of a product on the backend's file host. Medusa stores no alternative text or size */
export interface ProductImage {
  id: string
  url: string
}

/** A value of an option, like `M` for the size */
export interface ProductOptionValue {
  id: string
  /** Translated in the market's store locale */
  value: string
}

/** An option the shopper chooses, like the size, with its values in the admin's order */
export interface ProductOption {
  id: string
  /** Translated in the market's store locale, like `Taille` */
  title: string
  values: ProductOptionValue[]
}

/** A variant, one combination of option values, with what the market makes of it */
export interface ProductVariant {
  id: string
  /** Its option values, like `M / Black`, translated */
  title: string
  /** The id of its value for each option, by option id */
  options: Record<string, string>
  /** Its price in the market, missing when it has none there, see `variantPrice` */
  price?: ProductPrice
  /** Whether it is in stock, see `isVariantInStock` */
  inStock: boolean
  /** Whether it can be bought in the market, see `isVariantPurchasable`, the one rule of the cards, the page and quick add */
  purchasable: boolean
  /** Whether it has only a few left, see `isLowStock` */
  lowStock: boolean
  /** How many are left, only for a variant that tracks its stock and takes no backorder */
  quantity?: number
  /**
   * The ids of the images it shows, its own first, then the product's images that belong to no variant, each in the
   * product's order
   */
  images: string[]
}

/** A product category of the product, a department or a type, see `productSections` */
export interface ProductCategory {
  id: string
  handle: string
  /** Translated */
  title: string
  parentId?: string
}

/** Everything the product page shows of a product, in a market, kept small since it goes in the page's payload */
export interface ProductDetail {
  id: string
  handle: string
  title: string
  /** As the store wrote it, in markdown, see `renderUntrustedMarkdown` */
  description?: string
  material?: string
  thumbnail?: string
  /** In the product's order */
  images: ProductImage[]
  options: ProductOption[]
  /** In the Store API's order, the first purchasable one is selected when the URL selects none */
  variants: ProductVariant[]
  collection?: { id: string, handle: string, title: string }
  categories: ProductCategory[]
}

const byRank = <T extends { rank?: number | null }>(items: T[]) =>
  items.map((item, index) => ({ item, index })).sort((a, b) => (a.item.rank ?? Infinity) - (b.item.rank ?? Infinity) || a.index - b.index).map(({ item }) => item)

/** The product page's view of a product requested with `PRODUCT_PAGE_FIELDS` */
export const toProductDetail = (product: HttpTypes.StoreProduct): ProductDetail => {
  const images = byRank(product.images ?? []).map(image => ({ id: image.id, url: image.url }))
  const variants = product.variants ?? []

  // A variant's images are its own and the product's images that no variant has. With several variants, an image every
  // one of them shows is one of the latter
  const shown = variants.map(variant => new Set((variant.images ?? []).map(image => image.id)))
  const shared = new Set(variants.length > 1 ? images.map(image => image.id).filter(id => shown.every(ids => ids.has(id))) : [])

  // The option of each value, by the value's id
  const optionOf = new Map((product.options ?? []).flatMap(option => (option.values ?? []).map(value => [value.id, option.id])))

  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    description: product.description?.trim() || undefined,
    material: product.material || undefined,
    thumbnail: product.thumbnail ?? images[0]?.url,
    images,
    options: (product.options ?? []).map(option => ({
      id: option.id,
      title: option.title,
      values: byRank(option.values ?? []).map(value => ({ id: value.id, value: value.value }))
    })),
    variants: variants.map((variant, index) => {
      const tracked = !!variant.manage_inventory && !variant.allow_backorder

      return {
        id: variant.id,
        title: variant.title ?? '',
        options: Object.fromEntries((variant.options ?? []).flatMap(value => optionOf.has(value.id) ? [[optionOf.get(value.id)!, value.id]] : [])),
        price: variantPrice(variant),
        inStock: isVariantInStock(variant),
        purchasable: isVariantPurchasable(variant),
        lowStock: isLowStock(variant),
        quantity: tracked ? Math.max(variant.inventory_quantity ?? 0, 0) : undefined,
        images: images
          .filter(image => shown[index]!.has(image.id))
          .sort((a, b) => Number(shared.has(a.id)) - Number(shared.has(b.id)))
          .map(image => image.id)
      }
    }),
    collection: product.collection ? { id: product.collection.id, handle: product.collection.handle, title: product.collection.title } : undefined,
    categories: (product.categories ?? []).map(category => ({
      id: category.id,
      handle: category.handle,
      title: category.name,
      parentId: category.parent_category_id ?? undefined
    }))
  }
}

/**
 * A product by its handle in a market: its region and country for the calculated prices, its store locale for the
 * translated text, which the client sends. `undefined` when no published product of the publishable key's sales channel
 * has the handle
 */
export const loadProduct = async (client: CatalogClient, market: Market, handle: string, { signal }: CatalogRequestOptions = {}) => {
  const { products } = await client.client.fetch<HttpTypes.StoreProductListResponse>('/store/products', {
    query: {
      handle,
      limit: 1,
      region_id: market.regionId,
      country_code: market.countryCode,
      fields: PRODUCT_PAGE_FIELDS
    },
    signal
  })

  return products[0] ? toProductDetail(products[0]) : undefined
}

/**
 * The department and the types of a product, the categories its breadcrumb and its recommendations follow, by the rule
 * of `catalogSections`: its department is the category the main menu links to, its types its other top-level categories
 * outside `hidden`. Read from the product alone, so the page doesn't need the whole catalog
 */
export const productSections = (product: Pick<ProductDetail, 'categories'>, menu: Parameters<typeof menuCollectionHandles>[0], hidden: string[]) => {
  const linked = menuCollectionHandles(menu)
  const department = linked.map(handle => product.categories.find(category => category.handle === handle)).find(Boolean)

  return {
    department,
    types: product.categories.filter(category => !category.parentId && !linked.includes(category.handle) && !hidden.includes(category.handle))
  }
}

/** How many products each row next to a product shows, see `loadRelatedProducts` */
export const RELATED_PRODUCTS = { collection: 3, types: 6 }

/**
 * The products shown next to a product, newest first, without the product itself:
 * - `collection`: other products of its collection, beside the buy panel
 * - `types`: other products of its type categories, in the grid under it
 *
 * Each is empty when the product has no collection or no type. One request more than the row shows makes up for the
 * product itself
 */
export const loadRelatedProducts = async (client: CatalogClient, market: Market, product: Pick<ProductDetail, 'id' | 'collection'>, types: Pick<ProductCategory, 'id'>[], { signal }: CatalogRequestOptions = {}) => {
  const others = (cards: ProductCard[], limit: number) => cards.filter(card => card.id !== product.id).slice(0, limit)

  const [collection, recommendations] = await Promise.all([
    product.collection
      ? loadProductCards(client, market, { collection_id: product.collection.id, limit: RELATED_PRODUCTS.collection + 1 }, { signal })
      : [],
    types.length
      ? loadProductCards(client, market, { category_id: types.map(type => type.id), limit: RELATED_PRODUCTS.types + 1 }, { signal })
      : []
  ])

  return {
    collection: others(collection, RELATED_PRODUCTS.collection),
    types: others(recommendations, RELATED_PRODUCTS.types)
  }
}
