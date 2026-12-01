import { localHttps } from '@shopify/hydrogen/vite'

import { CART_FRAGMENT } from './shared/cart'
import { PREDICTIVE_SEARCH_COLLECTION_FRAGMENT } from './shared/search'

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
    'nuxt-agent-discovery',
    'botid/nuxt'
  ],

  app: {
    head: {
      // The WebMCP origin trial offers the agent tools in Chrome and Edge without a flag. The tokens only work on
      // `shop-template.nuxt.dev`, a deployment on another domain needs its own from each browser's origin trials.
      // Chrome's expires on March 30, 2027: https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241
      // Edge's expires on January 10, 2027: https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/
      // Each has its own `key`, unhead would otherwise keep only the last `origin-trial` meta
      meta: [{
        'key': 'origin-trial-chrome',
        'http-equiv': 'origin-trial',
        'content': 'AoiBvp9wOKAm993IF8F47fO89n2YuAXW/7cbrknAoqDS3ts19YiGY4Fe7beDsdROvJxZSP/HRu7Hlb3sPsflVQQAAABWeyJvcmlnaW4iOiJodHRwczovL3Nob3AtdGVtcGxhdGUubnV4dC5kZXY6NDQzIiwiZmVhdHVyZSI6IldlYk1DUCIsImV4cGlyeSI6MTgwNjM2NDgwMH0='
      }, {
        'key': 'origin-trial-edge',
        'http-equiv': 'origin-trial',
        'content': 'A2nnToelfnbE81F97TR1Py1nRh5XarzW0cJfHkwtI/KVFKTD8H8YM1kWDO190Xmx8BzMhbZ2iBIZueR4I3syYhkAAABWeyJvcmlnaW4iOiJodHRwczovL3Nob3AtdGVtcGxhdGUubnV4dC5kZXY6NDQzIiwiZmVhdHVyZSI6IldlYk1DUCIsImV4cGlyeSI6MTc5OTU4MTU3M30='
      }]
    }
  },

  css: ['~/assets/main.css'],

  // `<img-auto-parallax>` is a custom element, defined by `img-auto-parallax` once a panel shows it
  vue: {
    compilerOptions: {
      isCustomElement: tag => tag === 'img-auto-parallax'
    }
  },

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
    // The homepage, the catalog, their markdown versions, the `llms.txt` files and `openapi.json` stay in the browser for
    // two minutes, so a link prefetched on hover is ready on click, and on the CDN for an hour, see `server/plugins/cache.ts`.
    // The `cache` rule also makes a navigation read the next page's data from its `_payload.json`. `modules/markets.ts`
    // gives each market's pages the rules of the default market's, `/raw/**` already covers every market
    ...Object.fromEntries(['/', '/products/**', '/collections/**', '/pages/**', '/policies/**', '/blogs', '/blogs/**', '/raw/**', '/llms.txt', '/llms-full.txt', '/openapi.json']
      .map(path => [path, { cache: { maxAge: 2 * 60, headersOnly: true } }])),
    // Search results stay fresh, like the search page
    '/raw/search.md': { cache: false },
    '/raw/*/search.md': { cache: false },
    '/account/**': { headers: { 'cache-control': 'no-store' } },
    '/*/account/**': { headers: { 'cache-control': 'no-store' } }
  },

  devServer: httpsPlugin.api.getDevServerConfig(),

  experimental: {
    // The first load reads its data from the HTML, a navigation to a cached page from its `_payload.json`, which the CDN
    // caches next to the page. A link prefetches it with the page's code, so the data is in the browser on click
    payloadExtraction: 'client',

    // A prefetched link also preloads the image of its page's largest paint, like the gallery's first image
    prefetchPreloadTags: true,

    // Agents in the browser can use the store through WebMCP tools: Shopify's, which Hydrogen loads, for the catalog, the
    // cart and the checkout, and the app's own, which the components that offer them register with `@tool` or
    // `useAgentTool`, like choosing a product's options, filtering a collection or applying a discount code
    webmcp: true,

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
    plugins: [httpsPlugin],
    // Pre-bundling would move the package away from its bundled depth model and ONNX Runtime's `.wasm`
    optimizeDeps: {
      exclude: ['img-auto-parallax', 'onnxruntime-web']
    }
  },

  hooks: {
    // Lazy chunks, like the search palette, the mega menu panels or the cards that hydrate on scroll, load when they're
    // needed instead of being prefetched with every page, where they competed with the largest image on slow connections.
    // The chunks of the page aren't preloaded either: their 90 or so `modulepreload` tags downloaded 360 KB of scripts
    // before the largest image on a phone. The entry imports them once it runs, so the page hydrates a little later
    'build:manifest'(manifest) {
      for (const chunk of Object.values(manifest)) {
        if (chunk.resourceType !== 'script') continue

        chunk.prefetch = false
        if (!chunk.isEntry) chunk.preload = false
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
    // Only the pages the Shopify source can answer, so agents never get a markdown 404 for the cart or the account.
    // `/index` makes `/index.md` the home page's twin, the module already maps it to `/`
    routes: ['', '/*'].flatMap(prefix => [
      `${prefix}/index`,
      `${prefix}/search`,
      `${prefix}/products/*`,
      `${prefix}/collections/*`,
      `${prefix}/pages/*`,
      `${prefix}/policies/*`,
      `${prefix}/blogs`,
      `${prefix}/blogs/*`,
      `${prefix}/blogs/*/*`
    ]).concat('/'),
    discovery: {
      links: [{
        href: '/openapi.json',
        rel: 'service-desc',
        type: 'application/vnd.oai.openapi+json',
        title: 'OpenAPI: the markdown pages and the UCP endpoint',
        anchor: '/'
      }]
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
    detectBrowserLanguage: false,
    experimental: {
      // One route per page for every market, like `/:locale(de-de|fr-fr|...)/products/:handle`, instead of a copy per
      // market. The 45 markets made the routes 19 KB of every page's scripts
      compactRoutes: true
    }
  },

  // The icons of the app ship with its code, a page rendered in the browser would otherwise fetch the ones its server
  // render didn't need from the Iconify API, like the gallery's fullscreen button
  icon: {
    clientBundle: {
      scan: true
    }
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
        'Use this store to find products, compare their options, prices and stock, read its shipping, refund and privacy policies, and buy for a shopper.',
        'The home page, search results and every product, collection, page, policy and article are available as markdown with `Accept: text/markdown` or `.md` at the end of the URL, like `/index.md` and `/search.md?q=hoodie`.',
        'Prices and availability follow the market in the URL, like `/de-de/products/sweatpants.md` in euros for a store that sells in Germany.'
      ].join(' ')
    }, {
      // Shopify answers these through the Universal Commerce Protocol, which `@nuxtjs/shopify` forwards from this domain
      title: 'Buy for a shopper',
      description: [
        `Carts and checkout go through Shopify's Universal Commerce Protocol (UCP), an MCP server at \`POST ${siteUrl ?? ''}/api/ucp/mcp\` that takes JSON-RPC. Call \`tools/list\` for every tool and its schema, and read the [UCP profile](${siteUrl ?? ''}/.well-known/ucp) for the versions and capabilities the store supports.`,
        'Each call needs `params.arguments.meta.ucp-agent.profile`, the URL of your agent\'s own UCP profile, which Shopify fetches. A tool is only offered when that profile declares its capability, like `dev.ucp.shopping.cart` for carts or `dev.ucp.common.ask` for `ask_business`.',
        [
          '1. Find products with `search_catalog`, the shopper\'s words in `catalog.query` and their `address_country` and `currency` in `catalog.context`. Each product has its `handle`, so `/products/<handle>.md` is its page here, and its variants with their ID, price and availability. `get_product` narrows a product to the variant matching the options the shopper picked.',
          '2. Create a cart with `create_cart`, a variant ID in `item.id` and a `quantity` for each of `cart.line_items`. Change it with `update_cart`.',
          '3. Create a checkout with `create_checkout`, the cart\'s `id` in `checkout.cart_id` and the same `line_items`. It stays `incomplete` and lists what it still needs in `messages`, like an email and a shipping address. Send them with `update_checkout` in `buyer.email` and `fulfillment.methods[].destinations`. The shipping options come back in `fulfillment.methods[].groups[].options`, the chosen one in `selected_option_id`. The checkout is `ready_for_complete` once nothing is missing.',
          '4. Hand the shopper the checkout\'s `continue_url` to review the order and pay on Shopify. Only call `complete_checkout` when the UCP profile lists a payment handler your agent supports, and after the shopper has approved the payment.',
          '5. Ask anything the pages don\'t answer, like shipping times or how to return an item, with `ask_business` and the question in `ask.query`.'
        ].join('\n'),
        'Prices in UCP responses are integers in the currency\'s minor units, so `{ "amount": 9000, "currency": "USD" }` is $90.00.'
      ].join('\n\n')
    }],
    full: {
      title: 'Full catalog',
      description: 'Every page of the storefront as markdown in a single file.'
    },
    // Prices and stock change, so the documents are rendered at runtime instead of at build time, then cached like the
    // homepage, see `routeRules`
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

    predictiveSearch: {
      fragments: {
        collection: PREDICTIVE_SEARCH_COLLECTION_FRAGMENT
      }
    },

    clients: {
      storefront: {
        mock: mock && (mockCatalog || true),

        // On Vercel, the Storefront API responses are shared between instances through the runtime cache, so a page
        // rendered again on a cold instance doesn't call Shopify
        ...process.env.VERCEL && { cache: { server: { driver: 'vercel-runtime-cache' } } }
      }
    }
  },

  // The store's resources come from Shopify, the template's own pages are found in `app/pages`
  sitemap: {
    sources: ['/api/__sitemap__/urls']
  }
})
