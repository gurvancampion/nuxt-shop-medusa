/**
 * Shared names and helpers for the demo seed in src/migration-scripts.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database.
 */
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

import type { Logger, MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { uploadFilesWorkflow } from '@medusajs/medusa/core-flows'

export const DEMO_SALES_CHANNEL_NAME = 'Storefront'
export const DEMO_PUBLISHABLE_KEY_TITLE = 'Storefront'
export const DEMO_STOCK_LOCATION_NAME = 'Main Warehouse'

/** The store locale every seeded text is translated to. The source text is English. */
export const DEMO_TRANSLATION_LOCALE = 'fr-FR'

/** Where the seed images live, relative to the directory Medusa runs from */
const SEED_IMAGES_DIR = join(process.cwd(), 'seed', 'images')

export const warnDemoOnly = (logger: Logger, step: string) => {
  logger.warn(`Seeding demo data (${step}). The demo seed is for local demos only: never run it against a production database.`)
}

/**
 * Stops a seed script that already ran partly on this database. Medusa runs a
 * script again when it did not finish, but these scripts only create data:
 * rather than duplicate it, they stop and ask for an empty database.
 */
export const assertNotSeeded = (alreadySeeded: boolean, step: string) => {
  if (alreadySeeded) {
    throw new Error(`The demo seed (${step}) already ran partly on this database and cannot resume. Run \`docker compose down -v\`, then start again.`)
  }
}

export const getDemoSalesChannel = async (container: MedusaContainer) => {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [salesChannel] } = await query.graph({
    entity: 'sales_channel',
    fields: ['id'],
    filters: { name: DEMO_SALES_CHANNEL_NAME }
  })

  if (!salesChannel) {
    throw new Error(`The "${DEMO_SALES_CHANNEL_NAME}" sales channel is missing: run the earlier seed scripts first.`)
  }

  return salesChannel as { id: string }
}

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

/**
 * Uploads seed images through the File Module, so the demo stack serves them
 * like any image added in the admin.
 *
 * @returns The public URL of each file, by file name
 */
export const uploadSeedImages = async (container: MedusaContainer, filenames: string[]) => {
  const files = await Promise.all([...new Set(filenames)].map(async filename => ({
    filename,
    mimeType: MIME_TYPES[extname(filename).toLowerCase()] ?? 'application/octet-stream',
    content: (await readFile(join(SEED_IMAGES_DIR, filename))).toString('base64'),
    access: 'public' as const
  })))

  const { result } = await uploadFilesWorkflow(container).run({ input: { files } })

  return Object.fromEntries(files.map((file, index) => [file.filename, result[index]!.url]))
}
