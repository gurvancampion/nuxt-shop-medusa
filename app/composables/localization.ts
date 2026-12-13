import type { Locale } from '#i18n'
import type { Market } from '#shared/types/market'

import { markets } from '#markets'

type Split<S extends string, D extends string>
  = string extends S ? string[]
    : S extends '' ? []
      : S extends `${infer T}${D}${infer U}` ? [T, ...Split<U, D>] : [S]

const split = <S extends string, D extends string>(s: S, d: D): Split<S, D> => s.split(d) as Split<S, D>

export const useLocalization = () => {
  const { locale } = useI18n()

  const getLanguage = (locale: Locale) => split(locale, '-')[0]
  const getCountry = (locale: Locale) => split(locale, '-')[1]

  const language = computed(() => getLanguage(locale.value))
  const country = computed(() => getCountry(locale.value))

  return {
    language,
    country,

    getLanguage,
    getCountry
  }
}

/**
 * The market of the page: its Medusa region for prices, its country for tax-inclusive prices and its store locale for
 * translated text. Product requests take `region_id` and `country_code` from it, the client already sends its locale
 */
export const useMarket = () => {
  const { locale } = useI18n()
  const { store } = useAppConfig()

  return computed<Market>(() => resolveMarket(locale.value, store.locales))
}

// Discount links and the storefront's API routes have no market in their URL, they read it from this cookie in
// `server/plugins/market.ts`
export const useMarketCookie = () => useCookie<Locale | undefined>('market', {
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax'
})

/** A country the store sells to, as the market selector lists it */
export interface LocaleSelectCountry {
  /** Its ISO code, like `FR` */
  code: string
  label: string
  flag: string
  /** Its currency's code and symbol, like `EUR €` */
  currency: string
  active: boolean
  /** The market of this country in the current language */
  locale: Locale
}

/** A language the store is in, as the market selector lists it */
export interface LocaleSelectLanguage {
  /** Its code, like `fr` */
  code: string
  label: string
  active: boolean
  /** The market of this language in the current country */
  locale: Locale
}

/**
 * The countries and languages of the market selector, and the switch between markets. They come from the markets the
 * storefront was built with, so the footer and the selector need no request, on cached pages too
 */
export const useLocaleSelect = async () => {
  const { language: currentLanguage, country: currentCountry } = useLocalization()
  const switchLocalePath = useSwitchLocalePath()
  const { locales } = useI18n()
  const market = useMarketCookie()

  const toFlag = (isoCode: string) => String.fromCodePoint(...[...isoCode.toUpperCase()]
    .map(char => 0x1F1A5 + char.charCodeAt(0)))

  // The countries that have a market in the current language. Medusa names countries in English, so the names come
  // from the browser's and the server's own translations
  const countries = computed<LocaleSelectCountry[]>(() => {
    const regionNames = new Intl.DisplayNames([currentLanguage.value], { type: 'region' })

    return markets
      .filter(item => item.language === currentLanguage.value)
      .map((item) => {
        const code = item.countryCode.toUpperCase()

        return {
          code,
          label: regionNames.of(code) ?? code,
          flag: toFlag(code),
          currency: `${item.currencyCode.toUpperCase()} ${currencySymbol(item.currencyCode, item.code)}`,
          active: item.countryCode === currentCountry.value,
          locale: item.code as Locale
        }
      })
      .sort((a, b) => a.label.localeCompare(b.label, currentLanguage.value))
  })

  // The languages that have a market in the current country, named in their own language
  const languages = computed<LocaleSelectLanguage[]>(() => markets
    .filter(item => item.countryCode === currentCountry.value)
    .map(item => ({
      code: item.language,
      label: locales.value.find(locale => locale.code === item.code)?.name ?? item.language.toUpperCase(),
      active: item.language === currentLanguage.value,
      locale: item.code as Locale
    })))

  // The page reloads in the new market, so everything on it, like the cart and cached data, starts from that market
  const select = async (locale: Locale) => {
    market.value = locale

    await navigateTo(switchLocalePath(locale), { external: true })
  }

  return {
    countries,
    languages,
    select
  }
}
