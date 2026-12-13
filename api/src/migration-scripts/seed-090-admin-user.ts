/**
 * Demo seed: the admin user, with the email and password of
 * `MEDUSA_ADMIN_EMAIL` and `MEDUSA_ADMIN_PASSWORD` (by default
 * `admin@example.com` and `supersecret`).
 *
 * The demo seed is for local demos only. Never run it against a production
 * database. Medusa runs each script of this directory once, in name order,
 * during `medusa db:migrate`.
 *
 * Does what `medusa user --email <email> --password <password>` does.
 */
import { MedusaModule } from '@medusajs/framework/modules-sdk'
import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules, RBAC_SUPER_ADMIN_ROLE_ID } from '@medusajs/framework/utils'
import { createUsersWorkflow } from '@medusajs/medusa/core-flows'

import { assertNotSeeded, warnDemoOnly } from '../lib/demo-seed'

export default async function seedAdminUser({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  warnDemoOnly(logger, 'admin user')

  const email = process.env.MEDUSA_ADMIN_EMAIL || 'admin@example.com'
  const password = process.env.MEDUSA_ADMIN_PASSWORD || 'supersecret'

  const existingUsers = await container.resolve(Modules.USER).listUsers({ email })
  assertNotSeeded(existingUsers.length > 0, 'admin user')

  // Give the super admin role when role-based access control is installed
  let roles: { role_id: string }[] = []
  if (MedusaModule.isInstalled(Modules.RBAC)) {
    const superAdminRoles = await container.resolve(Modules.RBAC).listRbacRoles({ id: RBAC_SUPER_ADMIN_ROLE_ID })
    roles = superAdminRoles.map(role => ({ role_id: role.id }))
  }

  const { result: [user] } = await createUsersWorkflow(container).run({
    input: { users: [{ email, roles }] }
  })

  const auth = container.resolve(Modules.AUTH)
  const { authIdentity, error } = await auth.register('emailpass', { body: { email, password } })

  if (error || !authIdentity) {
    throw new Error(`Could not register the admin user: ${error}`)
  }

  await auth.updateAuthIdentities({
    id: authIdentity.id,
    app_metadata: { user_id: user!.id }
  })

  logger.info(`Seeded the admin user ${email}.`)
}
