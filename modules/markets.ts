import type { HttpTypes } from '@medusajs/types'
import type { Nuxt } from 'nuxt/schema'
import type { LocaleObject } from '@nuxtjs/i18n'
import type { Market } from '../shared/types/market'

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { addTemplate, defineNuxtModule, useLogger } from 'nuxt/kit'
import { createMedusaClient } from '../shared/utils/medusa'

export interface ModuleOptions {
  /** The default market, the one without a URL prefix, like `en-gb`. By default the first country of the first region, in English */
  defaultMarket?: string
  /** The demo backend's file, when the backend's URL came from it, see `nuxt.config.ts` */
  demoBackendFile?: string
}

const toLocale = (language: string, country: string) => `${language}-${country}`.toLowerCase()

// Without a backend, or a backend without regions, the store has a single English market
const fallbackMarket: Market = { code: 'en-us', language: 'en', countryCode: 'us', currencyCode: 'usd', storeLocale: 'en-US' }

// A language's own name, like `Français`
const languageName = (language: string) => {
  const name = new Intl.DisplayNames([language], { type: 'language' }).of(language) ?? language

  return name.charAt(0).toLocaleUpperCase(language) + name.slice(1)
}

const setLanguageOptions = (nuxt: Nuxt, markets: Market[], defaultLocale: string) => {
  nuxt.options.i18n.defaultLocale = defaultLocale

  // A bare `hreflang` like `de` would otherwise point at the first market of its language, like `de-au`. It points at
  // the default market for its language, and at the market of the language's own country for the others, like `de-de`
  const defaultLanguage = defaultLocale.split('-')[0]

  nuxt.options.i18n.locales = markets.map(({ code, language, countryCode }): LocaleObject => ({
    code,
    language: `${language}-${countryCode.toUpperCase()}`,
    name: languageName(language),
    file: `${language}.json`,
    isCatchallLocale: code === defaultLocale || (language === countryCode && language !== defaultLanguage)
  }))
}

// A backend behind a firewall that drops the connection would otherwise hold the build for minutes
const withTimeout = <T>(promise: Promise<T>, seconds: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer after ${seconds} seconds`)), seconds * 1000)
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

// Every region with its countries, and the store's locales
const fetchStore = async (baseUrl: string, publishableKey?: string) => {
  const medusa = createMedusaClient({ baseUrl, publishableKey })
  const regions: HttpTypes.StoreRegion[] = []

  // The first region is the one created first
  while (true) {
    const page = await medusa.store.region.list({ fields: 'id,currency_code,*countries', order: 'created_at', limit: 100, offset: regions.length })

    regions.push(...page.regions)

    if (!page.regions.length || regions.length >= page.count) break
  }

  const { locales } = await medusa.store.locale.list()

  return { regions, locales }
}

// One market per country of every region and language of the store's locales that has a file in `i18n/locales`. A
// language takes the store's first locale for it, the `store.locales` app config can pick another one
const toMarkets = (nuxt: Nuxt, regions: HttpTypes.StoreRegion[], locales: HttpTypes.StoreLocale[]) => {
  const logger = useLogger('markets')
  const languages = new Map<string, string>()

  for (const { code } of locales) {
    const language = code.split('-')[0]!.toLowerCase()

    if (languages.has(language)) continue

    if (!existsSync(resolve(nuxt.options.rootDir, 'i18n/locales', `${language}.json`))) {
      logger.warn(`Skipping the store locale \`${code}\`: \`i18n/locales\` has no \`${language}.json\`.`)
      continue
    }

    languages.set(language, code)
  }

  // A store with no locale is in English, and its text comes without translation
  if (!languages.size) {
    if (locales.length) logger.warn('None of the store\'s locales has a file in `i18n/locales`. Using English.')

    languages.set('en', '')
  }

  const markets: Market[] = []

  for (const region of regions) {
    for (const { iso_2: country } of region.countries ?? []) {
      if (!country) continue

      for (const [language, storeLocale] of languages) {
        markets.push({
          code: toLocale(language, country),
          language,
          countryCode: country.toLowerCase(),
          regionId: region.id,
          currencyCode: region.currency_code.toLowerCase(),
          ...(storeLocale ? { storeLocale } : {})
        })
      }
    }
  }

  return markets
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'markets',
    configKey: 'markets'
  },

  // One locale per market, a country and a language like `fr-fr`, each with its own URL prefix except the default one.
  // The markets are read from the Medusa backend when the storefront is built, so a new region, country or store
  // locale needs a new build
  async setup(options, nuxt) {
    const logger = useLogger('markets')
    const { medusa, public: { medusa: publicMedusa } } = nuxt.options.runtimeConfig
    const baseUrl = medusa.backendUrl || publicMedusa.backendUrl

    let markets: Market[] = []

    if (!baseUrl) {
      logger.warn('No Medusa backend URL, set `NUXT_PUBLIC_MEDUSA_BACKEND_URL` or start the demo backend. Using a single `en-us` market.')
    } else {
      const store = await withTimeout(fetchStore(baseUrl, publicMedusa.publishableKey), 30).catch((error: Error) => {
        const cause = (error.cause as { code?: string } | undefined)?.code
        const message = `Failed to read the regions and locales of the Medusa backend at ${baseUrl}: ${error.message}${cause ? ` (${cause})` : ''}.`

        // Where the URL came from, and what to do about it
        const advice = medusa.backendUrl
          ? 'Check that the backend is running and that `NUXT_MEDUSA_BACKEND_URL` and `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` are right.'
          : options.demoBackendFile
            ? `The URL comes from \`${options.demoBackendFile}\`, which the demo backend writes when it starts and leaves behind when it stops. Start it with \`docker compose up -d --wait\`, or delete the file, or set \`NUXT_PUBLIC_MEDUSA_BACKEND_URL\` and \`NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY\` to another backend, or set \`NUXT_PUBLIC_MEDUSA_BACKEND_URL=""\` to build without one.`
            : 'Check that the backend is running and that `NUXT_PUBLIC_MEDUSA_BACKEND_URL` and `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` are right.'

        // A production build would otherwise ship a store with the wrong markets. In development and while preparing
        // types, a backend that doesn't answer leaves the store with a single market instead
        if (!nuxt.options.dev && !nuxt.options._prepare) {
          throw new Error(`${message} ${advice} Then build again.`, { cause: error })
        }

        logger.warn(`${message} Using a single \`en-us\` market. ${advice}`)
      })

      if (store) {
        markets = toMarkets(nuxt, store.regions, store.locales)

        if (!markets.length) logger.warn('The store has no region with a country. Using a single `en-us` market.')
      }
    }

    if (!markets.length) markets = [fallbackMarket]

    const defaultMarket = markets.find(market => market.code === options.defaultMarket?.toLowerCase())
      ?? markets.find(market => market.countryCode === markets[0]!.countryCode && market.language === 'en')
      ?? markets[0]!

    if (options.defaultMarket && defaultMarket.code !== options.defaultMarket.toLowerCase()) {
      logger.warn(`The default market \`${options.defaultMarket}\` isn't one of the store's markets. Using \`${defaultMarket.code}\`.`)
    }

    logger.info(`${markets.length} ${markets.length === 1 ? 'market' : 'markets'}, \`${defaultMarket.code}\` by default`)

    setLanguageOptions(nuxt, markets, defaultMarket.code)

    // The markets for the app and the server, `#markets`, see `shared/utils/markets.ts`. Plain JavaScript, which the
    // server build takes as is from the build directory, typed for TypeScript with JSDoc
    const template = addTemplate({
      filename: 'markets.js',
      write: true,
      getContents: () => [
        `/** @type {import('#shared/types/market').Market[]} */`,
        `export const markets = ${JSON.stringify(markets, null, 2)}`,
        '',
        `/** @type {import('#shared/types/market').Market} */`,
        `export const defaultMarket = markets[${markets.indexOf(defaultMarket)}]`,
        ''
      ].join('\n')
    })

    nuxt.options.alias['#markets'] = template.dst

    // Each market's pages are cached like the default market's. A `/*/products/**` rule would match them all, but some
    // deployment presets pass its `*` to the page as a `_1` query parameter, which then ends up in every link the page builds
    nuxt.hook('nitro:config', (config) => {
      const pages = Object.entries(config.routeRules ?? {}).filter(([path, rules]) => rules.cache && !path.startsWith('/llms') && !path.startsWith('/raw/'))

      for (const { code } of nuxt.options.i18n.locales as LocaleObject[]) {
        if (code === nuxt.options.i18n.defaultLocale) continue

        for (const [path, rules] of pages) {
          const localized = path === '/' ? `/${code}` : `/${code}${path}`

          config.routeRules![localized] = { ...config.routeRules![localized], cache: rules.cache }
        }
      }
    })

    nuxt.hook('i18n:registerModule', register => register({
      langDir: resolve(nuxt.options.rootDir, 'i18n/locales'),
      locales: nuxt.options.i18n.locales as LocaleObject[]
    }))
  }
})
