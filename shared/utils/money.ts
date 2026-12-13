// Prices from Medusa are numbers in the currency's major unit, like `12.5` for €12.50, next to a currency code that can
// be in lower case, like `eur`. The browser and the server format them the same way, with `Intl`

const formatters = new Map<string, Intl.NumberFormat>()

const formatter = (currencyCode: string, locale?: string) => {
  const key = `${locale ?? ''}|${currencyCode}`
  let format = formatters.get(key)

  if (!format) {
    format = new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode.toUpperCase() })
    formatters.set(key, format)
  }

  return format
}

/** An amount in its currency for a locale like `en-us` or `fr-fr`, like `$12.50` or `12,50 €` */
export const formatMoney = (amount: number | string, currencyCode: string, locale?: string) =>
  formatter(currencyCode, locale).format(Number(amount))

/** The narrow symbol of a currency in a locale, like `$` or `€`, for a price field's leading text */
export const currencySymbol = (currencyCode: string, locale?: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode.toUpperCase(), currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find(part => part.type === 'currency')?.value ?? currencyCode.toUpperCase()
