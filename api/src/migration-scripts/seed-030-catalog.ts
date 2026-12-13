/**
 * Demo seed, step 3: categories, collections, tags, options, products with
 * their images and stock. The catalog itself is in src/lib/demo-catalog.ts.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 *
 * Based on the seed of Medusa's starter (https://github.com/medusajs/dtc-starter),
 * Copyright (c) 2022 Medusa, MIT License: see THIRD_PARTY_NOTICES.md.
 */
import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, ProductStatus } from '@medusajs/framework/utils'
import {
  batchVariantImagesWorkflow,
  createCollectionsWorkflow,
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductOptionsWorkflow,
  createProductsWorkflow,
  createProductTagsWorkflow
} from '@medusajs/medusa/core-flows'

import { COLLECTIONS, DEPARTMENTS, OPTIONS, PRODUCTS, TAGS, TYPES } from '../lib/demo-catalog'
import type { DemoProduct } from '../lib/demo-catalog'
import { assertNotSeeded, DEMO_STOCK_LOCATION_NAME, getDemoSalesChannel, uploadSeedImages, warnDemoOnly } from '../lib/demo-seed'

/** Every combination of the product's option values, in option order */
const combinations = (options: DemoProduct['options']) =>
  Object.entries(options).reduce<Record<string, string>[]>(
    (variants, [title, values]) => variants.flatMap(variant => values.map(value => ({ ...variant, [title]: value }))),
    [{}]
  )

const variantTitle = (options: Record<string, string>) => Object.values(options).join(' / ')

const sku = (handle: string, options: Record<string, string>) =>
  [handle, ...Object.values(options)].join('-').replace(/\s+/g, '-').toUpperCase()

export default async function seedCatalog({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'catalog')

  // Checked before uploading, so a rerun never uploads the images again
  const { data: existingCategories } = await query.graph({
    entity: 'product_category',
    fields: ['id'],
    filters: { handle: [...DEPARTMENTS, ...TYPES].map(category => category.handle) }
  })
  assertNotSeeded(existingCategories.length > 0, 'catalog')

  const salesChannel = await getDemoSalesChannel(container)

  const { data: [stockLocation] } = await query.graph({
    entity: 'stock_location',
    fields: ['id'],
    filters: { name: DEMO_STOCK_LOCATION_NAME }
  })
  const { data: [shippingProfile] } = await query.graph({
    entity: 'shipping_profile',
    fields: ['id'],
    filters: { type: 'default' }
  })

  const urls = await uploadSeedImages(container, [
    ...[...DEPARTMENTS, ...TYPES].flatMap(category => category.images ? Object.values(category.images) : []),
    ...COLLECTIONS.flatMap(collection => Object.values(collection.images)),
    ...PRODUCTS.flatMap(product => [...product.images, ...Object.values(product.variantImages ?? {}).flat()])
  ])

  const bannerMetadata = (images?: { image: string, portrait_image: string }) => images && {
    image: urls[images.image],
    portrait_image: urls[images.portrait_image]
  }

  // Departments and types are flat categories that cross each other
  const { result: categories } = await createProductCategoriesWorkflow(container).run({
    input: {
      product_categories: [...DEPARTMENTS, ...TYPES].map((category, rank) => ({
        name: category.name.en,
        handle: category.handle,
        description: category.description.en,
        is_active: true,
        rank,
        metadata: bannerMetadata(category.images)
      }))
    }
  })
  const categoryId = (handle: string) => categories.find(category => category.handle === handle)!.id

  const { result: collections } = await createCollectionsWorkflow(container).run({
    input: {
      collections: COLLECTIONS.map(collection => ({
        title: collection.title.en,
        handle: collection.handle,
        metadata: bannerMetadata(collection.images)
      }))
    }
  })
  const collectionId = (handle: string) => collections.find(collection => collection.handle === handle)!.id

  const { result: tags } = await createProductTagsWorkflow(container).run({
    input: { product_tags: TAGS.map(tag => ({ value: tag.en })) }
  })
  const tagId = (value: string) => tags.find(tag => tag.value === value)!.id

  await createProductOptionsWorkflow(container).run({
    input: {
      product_options: OPTIONS.map(option => ({
        title: option.title.en,
        values: option.values.map(({ value }) => value),
        // Keeps sizes in size order rather than alphabetical order
        ranks: Object.fromEntries(option.values.map(({ value }, rank) => [value, rank]))
      }))
    }
  })
  const { data: options } = await query.graph({
    entity: 'product_option',
    fields: ['id', 'title', 'values.id', 'values.value'],
    filters: { title: OPTIONS.map(option => option.title.en) }
  })

  // One product at a time, last of the list first: each gets its own creation
  // time, so "newest first" lists them in the order of src/lib/demo-catalog.ts
  // and the date sort has a defined order
  for (const product of [...PRODUCTS].reverse()) {
    await createProductsWorkflow(container).run({
      input: {
        products: [{
          title: product.title.en,
          subtitle: product.subtitle.en,
          description: product.description.en,
          material: product.material.en,
          handle: product.handle,
          status: ProductStatus.PUBLISHED,
          weight: product.weight,
          shipping_profile_id: shippingProfile!.id,
          sales_channels: [{ id: salesChannel.id }],
          category_ids: [product.department, ...product.types].map(categoryId),
          collection_id: collectionId(product.collection),
          tag_ids: product.tags.map(tagId),
          thumbnail: urls[product.images[0]!],
          images: [...new Set([...product.images, ...Object.values(product.variantImages ?? {}).flat()])]
            .map(file => ({ url: urls[file]! })),
          options: Object.entries(product.options).map(([title, values]) => {
            const option = options.find(option => option.title === title)!
            return {
              id: option.id,
              value_ids: values.map(value => option.values.find(optionValue => optionValue.value === value)!.id)
            }
          }),
          variants: combinations(product.options).map(variantOptions => ({
            title: variantTitle(variantOptions),
            sku: sku(product.handle, variantOptions),
            options: variantOptions,
            manage_inventory: true,
            prices: Object.entries(product.prices).map(([currency_code, amount]) => ({ currency_code, amount }))
          }))
        }]
      }
    })
  }

  const { data: products } = await query.graph({
    entity: 'product',
    fields: [
      'handle',
      'images.id',
      'images.url',
      'variants.id',
      'variants.title',
      'variants.options.value',
      'variants.inventory_items.inventory_item_id'
    ],
    filters: { handle: PRODUCTS.map(product => product.handle) }
  })

  for (const product of products) {
    const demo = PRODUCTS.find(({ handle }) => handle === product.handle)!

    // Variant images, by option value: the white variants get the white images
    for (const variant of product.variants) {
      const files = variant.options.flatMap(option => demo.variantImages?.[option.value] ?? [])
      const imageIds = product.images
        .filter(image => files.some(file => urls[file] === image.url))
        .map(image => image.id)

      if (imageIds.length) {
        await batchVariantImagesWorkflow(container).run({ input: { variant_id: variant.id, add: imageIds } })
      }
    }

    await createInventoryLevelsWorkflow(container).run({
      input: {
        inventory_levels: product.variants.flatMap(variant => (variant.inventory_items ?? []).flatMap(item => item
          ? [{
              location_id: stockLocation!.id,
              inventory_item_id: item.inventory_item_id,
              stocked_quantity: demo.stock[variant.title] ?? demo.stock.default
            }]
          : []))
      }
    })
  }

  logger.info(`Seeded ${categories.length} categories, ${collections.length} collections and ${products.length} products.`)
}
