import type { Locale } from '#i18n'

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

// Requests without a market in their URL, like discount links, read it from this cookie on the server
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
 * The countries and languages of the market selector, and the switch between markets. Lists nothing until the markets
 * are read from the backend
 */
export const useLocaleSelect = async () => {
  const switchLocalePath = useSwitchLocalePath()
  const market = useMarketCookie()

  const countries = computed<LocaleSelectCountry[]>(() => [])
  const languages = computed<LocaleSelectLanguage[]>(() => [])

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
