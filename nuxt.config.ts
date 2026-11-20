import { readFileSync } from 'node:fs'
import { localHttps } from '@shopify/hydrogen/vite'

import { CART_FRAGMENT } from './shared/cart'

const httpsPlugin = localHttps({
  enabled: process.env.npm_lifecycle_event === 'dev:https'
})

// Canonical, `hreflang`, `llms.txt` and the markdown version of each page need absolute URLs
// Previews point at their own branch URL, so their links can be tested before they reach production
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`)
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
  || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : undefined)

// Hydrogen's variable names work alongside the module's own
const store = {
  name: process.env.PUBLIC_STORE_DOMAIN?.replace(/^https?:\/\//, '').replace(/\.myshopify\.com\/?$/, ''),
  storefrontId: process.env.PUBLIC_STOREFRONT_ID,
  publicAccessToken: process.env.PUBLIC_STOREFRONT_API_TOKEN,
  customerAccountClientId: process.env.PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID
}

// Without a Storefront API token, the template runs on the sample catalog of mock.shop, so it works right after cloning
const mock = !store.publicAccessToken
  && !process.env.NUXT_SHOPIFY_CLIENTS_STOREFRONT_PUBLIC_ACCESS_TOKEN
  && !process.env.NUXT_SHOPIFY_CLIENTS_STOREFRONT_PRIVATE_ACCESS_TOKEN

// `MOCK_SHOP_CATALOG` picks another catalog of the mock.shop directory, like `vesna` or `furniture`
const mockCatalog = process.env.MOCK_SHOP_CATALOG || undefined

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.resolve('@nuxtjs/shopify')), 'utf8'))

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    './modules/markets',
    '@nuxtjs/shopify',
    '@nuxtjs/critters',
    '@nuxtjs/i18n',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
    '@nuxt/image',
    '@nuxt/ui',
    '@comark/vue',
    'nuxt-llms',
    'nuxt-agent-discovery'
  ],

  css: ['~/assets/main.css'],

  site: {
    url: siteUrl,
    name: 'Nuxt Shop Template',
    // Vercel previews stay out of search engines, the robots module would otherwise replace their `noindex` header
    env: process.env.VERCEL_ENV
  },

  ui: {
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    },
    colorMode: false
  },

  appConfig: {
    shopify: {
      version
    }
  },

  runtimeConfig: {
    shopify: {
      name: mock ? mockCatalog || 'mock' : store.name || '',

      storefrontId: store.storefrontId || '',

      routeTemplates: {
        productInCollection: '/products/:productHandle'
      },

      clients: {
        storefront: {
          apiVersion: '2026-10',
          publicAccessToken: store.publicAccessToken || ''
        },

        // Customer accounts stay disabled until a client ID is set, and mock.shop has none
        customerAccount: {
          apiVersion: '2026-10',
          clientId: mock ? '' : store.customerAccountClientId || ''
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

  experimental: {
    // View transitions between pages, which Nuxt skips when the visitor prefers reduced motion
    viewTransition: true,

    // Links prefetch their page's code on hover, focus or touch instead of once visible, where a collection's dozens
    // of cards competed with its largest image
    defaults: {
      nuxtLink: {
        prefetchOn: { visibility: false, interaction: true }
      }
    }
  },

  compatibilityDate: '2026-08-09',

  vite: {
    plugins: [httpsPlugin]
  },

  hooks: {
    // Lazy chunks, like the search palette, the mega menu panels or the cards that hydrate on scroll, load when they're
    // needed instead of being prefetched with every page, where they competed with the largest image on slow connections
    'build:manifest'(manifest) {
      for (const chunk of Object.values(manifest)) {
        if (chunk.resourceType === 'script') chunk.prefetch = false
      }
    },

    // `@nuxtjs/robots` copies its rules to the public runtime config, which inlines them in every page, about 77 KB
    // for 45 markets. Only its server code reads them, from the private copy
    'nitro:config'(nitroConfig) {
      const runtimeConfig = nitroConfig.runtimeConfig as { public?: Record<string, unknown> } | undefined

      delete runtimeConfig?.public?.['nuxt-robots']
    }
  },

  agentDiscovery: {
    siteUrl,
    siteName: 'Nuxt Shop Template',
    source: '~~/server/utils/agent-source',
    // Only the pages the Shopify source can answer, so agents never get a markdown 404 for the cart or the account
    routes: ['', '/*'].flatMap(prefix => [
      `${prefix}/products/*`,
      `${prefix}/collections/*`,
      `${prefix}/pages/*`,
      `${prefix}/policies/*`,
      `${prefix}/blogs`,
      `${prefix}/blogs/*`,
      `${prefix}/blogs/*/*`
    ]).concat('/')
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  // The five languages of `i18n/locales` only need the Latin subsets, the others add `@font-face` rules to every page
  fonts: {
    families: [
      {
        name: 'Hanken Grotesk',
        provider: 'google',
        weights: [400, 500, 600, 700],
        subsets: ['latin', 'latin-ext']
      },
      {
        name: 'Bricolage Grotesque',
        provider: 'google',
        weights: [400, 500, 600, 700],
        subsets: ['latin', 'latin-ext']
      }
    ]
  },

  // Every visitor lands on the URL they asked for, so the root URL stays the same for search engines and shared links.
  // The market selector switches to another market
  i18n: {
    strategy: 'prefix_except_default',
    baseUrl: siteUrl,
    detectBrowserLanguage: false
  },

  // `@nuxt/image` 2 has no `xs` screen, which made it drop the phone sizes of every image
  image: {
    provider: 'shopify',
    screens: {
      xs: 320
    }
  },

  llms: {
    domain: siteUrl,
    title: 'Nuxt Shop Template',
    description: 'A Shopify storefront built with Nuxt UI. Every product, collection, page and policy is available as markdown.',
    sections: [{
      title: 'When to use',
      description: [
        'Use this store to find products, compare their options, prices and stock, and read its shipping, refund and privacy policies.',
        'Prices and availability follow the market in the URL, like `/de-de/products/sweatpants.md` in euros for a store that sells in Germany.',
        'Search with `/search?q=<terms>`. Checkout runs on Shopify and has to be completed by the buyer.'
      ].join(' ')
    }],
    full: {
      title: 'Full catalog',
      description: 'Every page of the storefront as markdown in a single file.'
    },
    // Prices and stock change, so the documents are rendered per request instead of at build time
    prerender: false
  },

  // Every market's prefix is added to these paths
  robots: {
    disallow: ['/cart', '/account', '/search', '/checkout', '/discount/', '/collections/*sort_by*', '/collections/*filter*&*filter*'],
    // Google's ads crawler ignores the `*` group
    groups: [{
      userAgent: ['AdsBot-Google'],
      disallow: ['/cart', '/account', '/search']
    }]
  },

  shopify: {
    cart: {
      fragment: CART_FRAGMENT
    },

    clients: {
      storefront: {
        mock: mock && (mockCatalog || true)
      }
    }
  },

  // The store's resources come from Shopify, the template's own pages are found in `app/pages`
  sitemap: {
    sources: ['/api/__sitemap__/urls']
  }
})
