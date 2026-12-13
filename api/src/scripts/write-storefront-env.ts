/**
 * Writes the demo publishable key, and the URL the browser reaches this
 * backend on, to an env file the storefront reads. The demo stack runs it on
 * every start, after seeding and before the server reports healthy.
 *
 *   medusa exec ./src/scripts/write-storefront-env.ts
 *
 * The file goes to `STOREFRONT_ENV_FILE` (default `.demo/storefront.env`). In
 * Docker, the start script deletes it before seeding, so a key left by an
 * earlier stack is never taken for the current one.
 */
import { chown, mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import type { ExecArgs } from '@medusajs/framework/types'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'

import { DEMO_PUBLISHABLE_KEY_TITLE } from '../lib/demo-seed'

export default async function writeStorefrontEnv({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const { data: [key] } = await query.graph({
    entity: 'api_key',
    fields: ['token'],
    filters: { type: 'publishable', title: DEMO_PUBLISHABLE_KEY_TITLE, revoked_at: null }
  })

  if (!key) {
    throw new Error(`No publishable key titled "${DEMO_PUBLISHABLE_KEY_TITLE}": the seed has not run.`)
  }

  const file = resolve(process.env.STOREFRONT_ENV_FILE || '.demo/storefront.env')
  const backendUrl = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000'

  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, [
    '# Written by the demo backend on every start. Do not edit: changes are overwritten.',
    `MEDUSA_BACKEND_URL=${backendUrl}`,
    `MEDUSA_PUBLISHABLE_KEY=${key.token}`,
    ''
  ].join('\n'), { mode: 0o644 })

  // Give the file to the owner of its directory: in Docker on Linux that is the
  // host user of the bind mount rather than root
  const { uid, gid } = await stat(dirname(file))
  await chown(file, uid, gid).catch(() => {})

  logger.info(`Wrote the storefront env file to ${file}`)
}
