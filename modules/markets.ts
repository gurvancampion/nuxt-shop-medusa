import type { Nuxt } from 'nuxt/schema'
import type { LocaleObject } from '@nuxtjs/i18n'

import { resolve } from 'node:path'
import { defineNuxtModule } from 'nuxt/kit'

const toLocale = (language: string, country: string) => `${language}-${country}`.toLowerCase()

const setLanguageOptions = (nuxt: Nuxt, language?: string, country?: string, locales?: LocaleObject[]) => {
  if (!locales || locales.length === 0) {
    locales = [{
      code: 'en-us',
      language: 'en-US',
      name: 'English',
      file: 'en.json'
    }]
  }

  const defaultLocale = toLocale(language ?? 'en', country ?? 'US')

  nuxt.options.i18n.defaultLocale = locales.some(locale => locale.code === defaultLocale) ? defaultLocale : locales[0]!.code

  // A bare `hreflang` like `de` would otherwise point at the first market of its language, like `de-au`. It points at
  // the default market for its language, and at the market of the language's own country for the others, like `de-de`
  const defaultLanguage = nuxt.options.i18n.defaultLocale.split('-')[0]

  nuxt.options.i18n.locales = locales.map((locale) => {
    const [language, country] = locale.code.split('-')

    return {
      ...locale,
      isCatchallLocale: locale.code === nuxt.options.i18n.defaultLocale || (language === country && language !== defaultLanguage)
    }
  })
}

export default defineNuxtModule({
  meta: {
    name: 'markets'
  },

  // One locale per market, a country and a language like `fr-fr`, each with its own URL prefix except the default one.
  // Until the markets are read from the backend, the store has a single market in English
  setup(_options, nuxt) {
    setLanguageOptions(nuxt)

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
