/**
 * Logs the password reset link of a customer, so the storefront's reset flow
 * can be completed locally without sending any email. For local demos only:
 * a real store sends this link by email through a notification provider
 * instead, and never logs it, since anyone who reads the log can reset the
 * password.
 *
 * Medusa emits `auth.password_reset` when the storefront asks for a reset
 * (`POST /auth/customer/emailpass/reset-password`), with a token that is valid
 * for 15 minutes and can be used once. It emits nothing for an email that has
 * no account, and the route answers the same either way.
 *
 * The link opens the storefront's reset screen with the token in the URL
 * fragment, which the browser never sends to a server or in a `Referer`. The
 * storefront may pass the URL prefix of the shopper's market in the request's
 * metadata, like `/fr-fr`, so the link opens in their language. The origin
 * always comes from `STOREFRONT_URL`, never from the request.
 */
import type { SubscriberArgs, SubscriberConfig } from '@medusajs/framework'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'

type PasswordResetData = {
  /** The email address of the account */
  entity_id: string
  actor_type: string
  token: string
  metadata?: Record<string, unknown>
}

// A market prefix of the storefront, like `/fr-fr`
const MARKET_PREFIX = /^\/[a-z]{2,3}-[a-z]{2}$/

export default async function passwordResetLink({
  event: { data },
  container
}: SubscriberArgs<PasswordResetData>) {
  if (data.actor_type !== 'customer') return

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  const origin = (process.env.STOREFRONT_URL || 'http://localhost:3000').replace(/\/+$/, '')
  const market = data.metadata?.market
  const prefix = typeof market === 'string' && MARKET_PREFIX.test(market) ? market : ''

  logger.info(`Password reset link for ${data.entity_id} (demo only, valid for 15 minutes): ${origin}${prefix}/account/reset#token=${encodeURIComponent(data.token)}`)
}

export const config: SubscriberConfig = {
  event: 'auth.password_reset'
}
