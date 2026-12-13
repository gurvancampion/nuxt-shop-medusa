import type { CountryCode, LanguageCode } from '#shopify/storefront'

export interface LocalizationParams {
  language: LanguageCode
  country: CountryCode
}

// The `@inContext` variables of a locale like `de-de`. A plain function: every page builds its queries with it, and a
// schema library here would load on every page for two `toUpperCase()` calls
export const toLocalizationParams = ({ language, country }: { language: string, country: string }): LocalizationParams => ({
  language: language.toUpperCase() as LanguageCode,
  country: country.toUpperCase() as CountryCode
})
