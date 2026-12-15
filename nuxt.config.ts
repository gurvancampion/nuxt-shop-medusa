import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { ASSISTANT_RATE_LIMIT } from './shared/utils/assistant'

// Canonical, `hreflang`, `llms.txt` and the markdown version of each page need absolute URLs
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL
  || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : undefined)

// The Medusa backend's URL and publishable key. They're needed at build time, when `modules/markets.ts` reads the
// regions and locales, and at runtime, where the same variables can change them. When neither variable is set, even to
// an empty value, they come from the file the demo backend writes on every start, see `api/README.md`. Stopping the
// demo leaves the file in place: `nuxt dev` then warns and uses a single market, a production build fails
const demoBackendFile = 'api/.demo/storefront.env'

const demoBackend = (() => {
  if (process.env.NUXT_PUBLIC_MEDUSA_BACKEND_URL !== undefined || process.env.NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY !== undefined) return undefined

  try {
    return parseEnv(readFileSync(new URL(`./${demoBackendFile}`, import.meta.url), 'utf8'))
  } catch {
    return undefined
  }
})()

const medusaBackendUrl = process.env.NUXT_PUBLIC_MEDUSA_BACKEND_URL || demoBackend?.MEDUSA_BACKEND_URL || ''

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    './modules/markets',
    '@nuxtjs/critters',
    '@nuxtjs/i18n',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
    '@nuxt/image',
    '@nuxt/ui',
    '@nuxt/content',
    '@comark/vue',
    'nuxt-llms',
    'nuxt-agent-discovery'
  ],

  css: ['~/assets/main.css'],

  site: {
    url: siteUrl,
    name: 'Nuxt Shop Template'
  },

  // Menus, blogs, articles, pages and policies are files in `content/`, see `content.config.ts`. They're read when the
  // storefront is built and shipped with the server, which restores them into an in-memory database on its first query:
  // nothing is written to disk and nothing calls a service. `node:sqlite` reads them, so no native package is built on
  // install
  content: {
    database: { type: 'sqlite', filename: ':memory:' },
    experimental: { sqliteConnector: 'native' },
    // With `nuxt-llms` installed, Nuxt Content would answer `/raw/<file path>.md` itself and list its page collections
    // in `llms.txt` by file path, without the market's prefix. The storefront's own markdown pages, with the market in
    // their URL, and the `llms` sections below are the only source instead
    llms: false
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

  // Filled in by the changes that connect each service. Values in `public` reach the browser, the others stay on the server
  runtimeConfig: {
    // The Medusa backend
    medusa: {
      // The URL the server reaches the backend on, like an internal address, `NUXT_MEDUSA_BACKEND_URL`. The public
      // URL by default
      backendUrl: process.env.NUXT_MEDUSA_BACKEND_URL || ''
    },

    // The shopping assistant. Its model key is `AI_GATEWAY_API_KEY`, which the AI SDK's gateway reads itself, see
    // `server/utils/assistant.ts`
    assistant: {
      // A model of the AI Gateway, `NUXT_ASSISTANT_MODEL`
      model: 'anthropic/claude-haiku-5.5',
      // The rate limit, see `shared/utils/assistant.ts`. An invalid value falls back to its default, with a warning.
      // Requests one visitor can send in each window, `NUXT_ASSISTANT_RATE_LIMIT`. A reply sends one per tool call, so
      // a question takes about 3 to 5
      rateLimit: ASSISTANT_RATE_LIMIT.rateLimit,
      // The window, in seconds, `NUXT_ASSISTANT_RATE_LIMIT_WINDOW`
      rateLimitWindow: ASSISTANT_RATE_LIMIT.rateLimitWindow,
      // The reverse proxies in front of the server that append the visitor's address to `X-Forwarded-For`,
      // `NUXT_ASSISTANT_PROXY_HOPS`. With 0 the visitor is the connection's address, behind a proxy every visitor
      // would share one limit
      proxyHops: ASSISTANT_RATE_LIMIT.proxyHops
    },

    public: {
      medusa: {
        // The URL the browser reaches the backend on, `NUXT_PUBLIC_MEDUSA_BACKEND_URL`
        backendUrl: medusaBackendUrl,
        // The publishable key, linked to the storefront's sales channel, `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY`
        publishableKey: process.env.NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || demoBackend?.MEDUSA_PUBLISHABLE_KEY || ''
      },
      // Stripe, for card and wallet payments. Without a publishable key no Stripe option shows and Stripe's script
      // never loads, even when the backend has the provider
      stripe: {
        // `NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, the key of the same Stripe account as the backend's secret key
        publishableKey: '',
        // How the backend's Stripe provider captures payments, `NUXT_PUBLIC_STRIPE_CAPTURE_METHOD`: `automatic` for its
        // `capture: true`, as the demo backend sets, or `manual` for `capture: false`, see `stripeCaptureMethod`. The
        // card form takes the capture method from the payment intent Medusa creates, and `nuxt dev` warns when the
        // intent's differs; the wallet buttons, whose form exists before any intent, are created with this one, and
        // Stripe refuses their payment when it doesn't match
        captureMethod: 'automatic'
      },
      assistant: {
        // Whether the server has a model key, set on each request by `server/plugins/assistant.ts`
        enabled: false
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
    '/*/account/**': { headers: { 'cache-control': 'no-store' } },
    // The cart page renders the visitor's cart
    '/cart': { headers: { 'cache-control': 'no-store' } },
    '/*/cart': { headers: { 'cache-control': 'no-store' } },
    // The search page renders the visitor's cart and session too, and its results stay fresh
    '/search': { headers: { 'cache-control': 'no-store' } },
    '/*/search': { headers: { 'cache-control': 'no-store' } },
    // Checkout renders the visitor's cart, with their email and address, and the confirmation their order. Its URLs,
    // like the order's id, aren't sent on to the next site, such as a policy's link or a payment provider
    '/checkout/**': { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } },
    '/*/checkout/**': { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } },
    // A discount link changes the visitor's cart, see `server/routes/discount/[code].get.ts`
    '/discount/**': { headers: { 'cache-control': 'no-store' } }
  },

  experimental: {
    // The first load reads its data from the HTML, a navigation to a cached page from its `_payload.json`, which the CDN
    // caches next to the page. A link prefetches it with the page's code, so the data is in the browser on click
    payloadExtraction: 'client',

    // A prefetched link also preloads the image of its page's largest paint, like the gallery's first image
    prefetchPreloadTags: true,

    // Agents in the browser can use the store through WebMCP tools, which the components that offer them register with
    // `@tool` or `useAgentTool`, like choosing a product's options, filtering a collection or applying a discount code.
    // Nuxt's `navigate` tool is offered by `app/components/app/NavigateTool.ts` instead, on every page but checkout's,
    // like the store's tools of `app/components/app/StoreTools.ts`, which search the catalog and read and change the cart
    webmcp: { navigate: false },

    // Links prefetch their page's code on hover, focus or touch instead of once visible, where a collection's dozens
    // of cards competed with its largest image
    defaults: {
      nuxtLink: {
        prefetchOn: { visibility: false, interaction: true }
      }
    }
  },

  compatibilityDate: '2026-08-09',

  nitro: {
    storage: {
      // The assistant's rate limit counts each visitor's requests here. It keeps the 10,000 latest visitors in the
      // server's memory, which bounds the memory it uses: past that many visitors in one window, the oldest counts are
      // dropped and those visitors start again from zero. A deployment with several instances can mount a shared driver
      // like Redis instead, where the limit is approximate under simultaneous requests, see `server/utils/assistant.ts`
      assistant: { driver: 'lru-cache', max: 10_000 }
    },

    hooks: {
      // The Medusa SDK's ES modules are compiled to ES6 with TypeScript's `this && this.__awaiter` helpers, which made
      // the server build warn about `this` once per helper, over a hundred times. Rollup already rewrites them to
      // `undefined`, which is what they mean in a module. Every other warning still shows
      'rollup:before'(_nitro, config) {
        const onwarn = config.onwarn

        config.onwarn = (warning, warn) => {
          if (warning.code === 'THIS_IS_UNDEFINED' && warning.id?.includes('/@medusajs/js-sdk/')) return

          if (onwarn) onwarn(warning, warn)
          else warn(warning)
        }
      }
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
    // The markdown version of each page, read from Medusa and the content files, see `server/utils/agent-source.ts`
    source: '~~/server/utils/agent-source',
    // Only the pages the source can answer, so agents never get a markdown 404 for the cart, the account or checkout.
    // `/index` makes `/index.md` the home page's twin, the module already maps it to `/`
    routes: ['', '/*'].flatMap(prefix => [
      `${prefix}/index`,
      `${prefix}/search`,
      `${prefix}/products/*`,
      `${prefix}/collections/*`,
      `${prefix}/collections/*/*`,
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
        title: 'OpenAPI: the markdown pages',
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

  image: {
    // `@nuxt/image` 2 has no `xs` screen, which made it drop the phone sizes of every image
    screens: {
      xs: 320
    },
    // Images are resized from the backend's file host, the backend itself with Medusa's local file provider. Another
    // host, like a bucket or a CDN, goes in `NUXT_IMAGE_DOMAINS`, read at build time, with its port when it has one: the
    // pages only send an image through the resizer when its host and port match, and show one on a host that isn't
    // listed from its own URL. The resizer itself checks the host name only, whatever the port, and has no setting for
    // ports. `IPX_HTTP_BLOCK_PRIVATE_IPS=true` at runtime makes it refuse private addresses, see `.env.example`
    domains: [medusaBackendUrl].filter(Boolean)
  },

  llms: {
    domain: siteUrl,
    title: 'Nuxt Shop Template',
    description: 'A storefront built with Nuxt UI and Medusa. Every product, collection, page and policy is available as markdown.',
    sections: [{
      title: 'When to use',
      description: [
        'Use this store to find products, compare their options, prices and stock, read its shipping, refund and privacy policies, and buy for a shopper.',
        'The home page, search results and every product, collection, page, policy and article are available as markdown with `Accept: text/markdown` or `.md` at the end of the URL, like `/index.md` and `/search.md?q=hoodie`.',
        'Prices and availability follow the market in the URL, like `/fr-fr/products/classic-tee.md` in euros for a store that sells in France.',
        'Listings and search take the page\'s own query string for their sort, filters and page, see `/openapi.json`.'
      ].join(' ')
    }, {
      title: 'Buy for a shopper',
      description: [
        'Carts and checkout happen on the site, in the shopper\'s browser: the markdown pages only read the store.',
        'An agent in the browser uses the WebMCP tools of the page, or opens the pages like any visitor. Every page but checkout has `search_catalog`, `get_product`, `show_variant`, `browse_store`, `get_page`, `get_cart`, `update_cart`, `proceed_to_checkout`, `navigate`, `set_market` and `list_discounts`, and some pages their own: `filter_products` on listings and search, `select_options` and `add_to_cart` on a product, `apply_discount` with the cart page or the open cart drawer and `save_note` on the cart page, once the cart holds an item, and the address and profile tools in the account.',
        'The shopper reviews the order and pays on the checkout page themselves: `proceed_to_checkout` only opens it, and the checkout page has no tool, so no tool pays or places an order.'
      ].join(' ')
    }],
    full: {
      title: 'Full catalog',
      description: 'Every page of the storefront as markdown in a single file.'
    },
    // Prices and stock change, so the documents are rendered at runtime instead of at build time, then cached like the
    // homepage, see `routeRules`
    prerender: false
  },

  // One market per country of every Medusa region and language of the store's locales, read when the storefront is
  // built, see `modules/markets.ts`. The default market has no URL prefix: the first country of the first region in
  // English, or the one set here, like `defaultMarket: 'en-gb'`
  markets: {
    // Named in the warnings and errors when the backend's URL came from the demo backend's file
    demoBackendFile: demoBackend?.MEDUSA_BACKEND_URL ? demoBackendFile : undefined
  },

  // Every market's prefix is added to these paths
  robots: {
    disallow: ['/cart', '/account', '/search', '/checkout', '/discount/', '/collections/*sort_by*', '/collections/*filter*&*filter*'],
    // Google's ads crawler ignores the `*` group
    groups: [{
      userAgent: ['AdsBot-Google'],
      disallow: ['/cart', '/account', '/search', '/checkout']
    }]
  }
})
