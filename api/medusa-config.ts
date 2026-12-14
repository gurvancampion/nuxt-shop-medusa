import { defineConfig, loadEnv } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

// The URL the browser reaches this server on. Uploaded files, including the
// seed images, are served from `<backendUrl>/static`.
const backendUrl = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000'
const redisUrl = process.env.REDIS_URL

// Stripe, only when its secret key is in the environment: without it the demo
// has the manual provider alone. The provider's id is `pp_stripe_stripe`, and
// `src/scripts/enable-stripe.ts` adds it to every region on each start. Its
// webhook is `/hooks/payment/stripe_stripe`, signed with the webhook secret.
const stripeApiKey = process.env.STRIPE_API_KEY

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET
    },
    // In production Medusa marks the admin session cookie `Secure`, and the
    // session middleware never sets such a cookie over plain HTTP, so the admin
    // could not sign in on http://localhost. Lift it only for an http URL.
    cookieOptions: backendUrl.startsWith('http://') ? { secure: false } : undefined
  },
  modules: [
    ...(stripeApiKey
      ? [
          {
            resolve: '@medusajs/medusa/payment',
            options: {
              providers: [
                {
                  resolve: '@medusajs/medusa/payment-stripe',
                  id: 'stripe',
                  options: {
                    apiKey: stripeApiKey,
                    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
                    // Immediate capture: Stripe charges the card when the
                    // shopper confirms, and most redirect methods need it.
                    // The storefront's capture setting matches it by default
                    // (`NUXT_PUBLIC_STRIPE_CAPTURE_METHOD`, `automatic`).
                    capture: true,
                    // The Stripe API version of the provider's requests. Its
                    // own default, `2024-04-10`, is older than the Stripe SDK
                    // it bundles (`stripe` 23.3.0, generated for this
                    // version), and Stripe logs a warning on every call with
                    // it. The same release, `endive`, as the Stripe.js the
                    // storefront loads. Change it with the provider, after a
                    // card, an authenticated, a redirect and a
                    // webhook-completed payment: see api/README.md
                    apiVersion: '2026-11-18.endive',
                    // The payment methods turned on in the Stripe dashboard,
                    // which the storefront's Payment Element shows
                    automaticPaymentMethods: true
                  }
                }
              ]
            }
          }
        ]
      : []),
    {
      resolve: '@medusajs/medusa/file',
      options: {
        providers: [
          {
            resolve: '@medusajs/medusa/file-local',
            id: 'local',
            options: {
              backend_url: `${backendUrl}/static`
            }
          }
        ]
      }
    },
    ...(redisUrl
      ? [
          {
            resolve: '@medusajs/medusa/event-bus-redis',
            options: { redisUrl }
          },
          {
            resolve: '@medusajs/medusa/workflow-engine-redis',
            options: { redis: { redisUrl } }
          },
          {
            resolve: '@medusajs/medusa/locking',
            options: {
              providers: [
                {
                  resolve: '@medusajs/medusa/locking-redis',
                  id: 'locking-redis',
                  is_default: true,
                  options: { redisUrl }
                }
              ]
            }
          }
        ]
      : [])
  ]
})
