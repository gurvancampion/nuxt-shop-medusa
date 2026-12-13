import { defineConfig, loadEnv } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

// The URL the browser reaches this server on. Uploaded files, including the
// seed images, are served from `<backendUrl>/static`.
const backendUrl = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000'
const redisUrl = process.env.REDIS_URL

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
    // Spike #23: Stripe, only when its secret key is in the environment.
    // The provider id becomes `pp_stripe_stripe`.
    ...(process.env.STRIPE_API_KEY
      ? [
          {
            resolve: '@medusajs/medusa/payment',
            options: {
              providers: [
                {
                  resolve: '@medusajs/medusa/payment-stripe',
                  id: 'stripe',
                  options: {
                    apiKey: process.env.STRIPE_API_KEY,
                    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
                    // STRIPE_CAPTURE=false switches to manual capture, to test both modes
                    capture: process.env.STRIPE_CAPTURE !== 'false',
                    automaticPaymentMethods: true,
                    ...(process.env.STRIPE_API_VERSION ? { apiVersion: process.env.STRIPE_API_VERSION } : {})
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
