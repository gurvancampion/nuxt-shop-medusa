import { readFileSync } from 'node:fs'
import { localHttps } from '@shopify/hydrogen/vite'

const httpsPlugin = localHttps({
  enabled: process.env.npm_lifecycle_event === 'dev:https'
})

// Canonical, `hreflang`, `llms.txt` and the markdown version of each page need absolute URLs
// Previews point at their own branch URL, so their links can be tested before they reach production
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`)
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
  || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : undefined)

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.resolve('@nuxtjs/shopify')), 'utf8'))

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    './modules/markets',
    '@nuxtjs/shopify',
    '@nuxtjs/critters',
    '@nuxtjs/i18n',
    '@nuxt/image',
    '@nuxt/ui',
    'nuxt-llms',
    'nuxt-agent-discovery'
  ],

  css: ['~/assets/main.css'],

  ui: {
    colorMode: false
  },

  appConfig: {
    shopify: {
      version
    }
  },

  runtimeConfig: {
    shopify: {
      name: 'nuxt-module-store',

      storefrontId: '187932',

      routeTemplates: {
        productInCollection: '/products/:productHandle'
      },

      clients: {
        storefront: {
          apiVersion: '2026-10',
          publicAccessToken: '40d025de5a3421a960e8d7970b922901'
        },

        customerAccount: {
          apiVersion: '2026-10',
          clientId: '5d5e8bd8-ce5f-4cdb-9556-bf330ade1e9b'
        }
      },

      analytics: {
        consent: {
          mode: 'default-banner'
        }
      }
    }
  },

  routeRules: {
    '/account/**': { headers: { 'cache-control': 'no-store' } },
    '/*/account/**': { headers: { 'cache-control': 'no-store' } }
  },

  devServer: httpsPlugin.api.getDevServerConfig(),

  compatibilityDate: '2026-08-09',

  vite: {
    plugins: [httpsPlugin]
  },

  agentDiscovery: {
    siteUrl,
    siteName: 'Nuxt Shopify Demo Store',
    source: '~~/server/utils/agent-source',
    // Only the pages the Shopify source can answer, so agents never get a markdown 404 for the cart or the account
    routes: ['', '/*'].flatMap(prefix => [
      `${prefix}/products/*`,
      `${prefix}/collections/*`,
      `${prefix}/pages/*`,
      `${prefix}/policies/*`,
      `${prefix}/blogs/*`,
      `${prefix}/blogs/*/*`
    ]).concat('/'),
    // The template's own `robots.txt` already disallows the cart, account and search pages of every market
    robots: {
      aiPolicy: false
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  fonts: {
    families: [
      {
        name: 'Source Sans 3',
        provider: 'google'
      }
    ]
  },

  i18n: {
    strategy: 'prefix_except_default',
    baseUrl: siteUrl
  },

  image: {
    provider: 'shopify'
  },

  llms: {
    domain: siteUrl,
    title: 'Nuxt Shopify Demo Store',
    description: 'A Shopify storefront built with Nuxt UI. Every product, collection, page and policy is available as markdown.',
    full: {
      title: 'Full catalog',
      description: 'Every page of the storefront as markdown in a single file.'
    },
    // Prices and stock change, so the documents are rendered per request instead of at build time
    prerender: false
  }
})
