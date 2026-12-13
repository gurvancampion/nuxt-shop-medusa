/**
 * Demo seed, step 4: the French translation of the catalog, regions and
 * shipping options, through the Translation Module. The source text is
 * English; a request for the `fr-FR` locale gets the French text.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 */
import type { CreateTranslationDTO, MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { createTranslationsWorkflow } from '@medusajs/medusa/core-flows'

import { COLLECTIONS, DEPARTMENTS, OPTIONS, PRODUCTS, TAGS, TYPES } from '../lib/demo-catalog'
import { DEMO_TRANSLATION_LOCALE, warnDemoOnly } from '../lib/demo-seed'

const REGION_NAMES: Record<string, string> = {
  'United States': 'États-Unis',
  'Europe': 'Europe',
  'United Kingdom': 'Royaume-Uni'
}

const SHIPPING_OPTION_NAMES: Record<string, string> = {
  'Standard Shipping': 'Livraison standard',
  'Express Shipping': 'Livraison express'
}

const SHIPPING_OPTION_TYPES: Record<string, { label: string, description: string }> = {
  standard: { label: 'Standard', description: 'Livrée sous 3 à 5 jours ouvrés.' },
  express: { label: 'Express', description: 'Livrée sous 1 à 2 jours ouvrés.' }
}

export default async function seedTranslations({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  warnDemoOnly(logger, 'translations')

  const translations: CreateTranslationDTO[] = []
  const translate = (reference: string, reference_id: string, fields: Record<string, string>) => {
    translations.push({ reference, reference_id, locale_code: DEMO_TRANSLATION_LOCALE, translations: fields })
  }

  const optionValueFr = new Map(OPTIONS.flatMap(option => option.values.map(({ value, fr }) => [value, fr ?? value])))

  const { data: products } = await query.graph({
    entity: 'product',
    fields: ['id', 'handle', 'variants.id', 'variants.options.value', 'variants.options.option.title'],
    filters: { handle: PRODUCTS.map(product => product.handle) }
  })

  for (const product of products) {
    const demo = PRODUCTS.find(({ handle }) => handle === product.handle)!
    translate('product', product.id, {
      title: demo.title.fr,
      subtitle: demo.subtitle.fr,
      description: demo.description.fr,
      material: demo.material.fr
    })

    // Variant titles are the option values, like `M / White`, in the product's option order
    const order = Object.keys(demo.options)
    for (const variant of product.variants) {
      const values = [...variant.options]
        .sort((a, b) => order.indexOf(a.option!.title) - order.indexOf(b.option!.title))
        .map(option => optionValueFr.get(option.value) ?? option.value)
      translate('product_variant', variant.id, { title: values.join(' / ') })
    }
  }

  const { data: options } = await query.graph({
    entity: 'product_option',
    fields: ['id', 'title', 'values.id', 'values.value'],
    filters: { title: OPTIONS.map(option => option.title.en) }
  })

  for (const option of options) {
    const demo = OPTIONS.find(({ title }) => title.en === option.title)!
    translate('product_option', option.id, { title: demo.title.fr })

    for (const value of option.values) {
      translate('product_option_value', value.id, { value: optionValueFr.get(value.value) ?? value.value })
    }
  }

  const { data: categories } = await query.graph({
    entity: 'product_category',
    fields: ['id', 'handle'],
    filters: { handle: [...DEPARTMENTS, ...TYPES].map(category => category.handle) }
  })

  for (const category of categories) {
    const demo = [...DEPARTMENTS, ...TYPES].find(({ handle }) => handle === category.handle)!
    translate('product_category', category.id, { name: demo.name.fr, description: demo.description.fr })
  }

  const { data: collections } = await query.graph({
    entity: 'product_collection',
    fields: ['id', 'handle'],
    filters: { handle: COLLECTIONS.map(collection => collection.handle) }
  })

  for (const collection of collections) {
    const demo = COLLECTIONS.find(({ handle }) => handle === collection.handle)!
    translate('product_collection', collection.id, { title: demo.title.fr })
  }

  const { data: tags } = await query.graph({
    entity: 'product_tag',
    fields: ['id', 'value'],
    filters: { value: TAGS.map(tag => tag.en) }
  })

  for (const tag of tags) {
    translate('product_tag', tag.id, { value: TAGS.find(({ en }) => en === tag.value)!.fr })
  }

  const { data: regions } = await query.graph({ entity: 'region', fields: ['id', 'name'] })

  for (const region of regions) {
    const name = REGION_NAMES[region.name]
    if (name) translate('region', region.id, { name })
  }

  const { data: shippingOptions } = await query.graph({
    entity: 'shipping_option',
    fields: ['id', 'name', 'type.id', 'type.code']
  })

  const translatedTypes = new Set<string>()
  for (const shippingOption of shippingOptions) {
    const name = SHIPPING_OPTION_NAMES[shippingOption.name]
    if (name) translate('shipping_option', shippingOption.id, { name })

    const type = shippingOption.type && SHIPPING_OPTION_TYPES[shippingOption.type.code]
    if (type && !translatedTypes.has(shippingOption.type.id)) {
      translatedTypes.add(shippingOption.type.id)
      translate('shipping_option_type', shippingOption.type.id, type)
    }
  }

  await createTranslationsWorkflow(container).run({ input: { translations } })

  logger.info(`Seeded ${translations.length} ${DEMO_TRANSLATION_LOCALE} translations.`)
}
