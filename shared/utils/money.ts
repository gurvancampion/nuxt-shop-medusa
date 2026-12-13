// Prices from Medusa are numbers in the currency's major unit, like `12.5` for €12.50, next to a currency code that can
// be in lower case, like `eur`. The browser and the server format them the same way, with `Intl`

type Display = 'symbol' | 'narrowSymbol'

const formatters = new Map<string, Intl.NumberFormat>()

// One formatter per locale, currency and display, whatever the case they come in: `eur` and `EUR`, `en-us` and `en-US`
// are the same to `Intl`
const formatter = (currencyCode: string, locale: string | undefined, currencyDisplay: Display) => {
  const currency = currencyCode.toUpperCase()
  const key = `${locale?.toLowerCase() ?? ''}|${currency}|${currencyDisplay}`
  let format = formatters.get(key)

  if (!format) {
    format = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay })
    formatters.set(key, format)
  }

  return format
}

/** An amount in its currency for a locale like `en-us` or `fr-fr`, like `$12.50` or `12,50 €` */
export const formatMoney = (amount: number | string, currencyCode: string, locale?: string) =>
  formatter(currencyCode, locale, 'symbol').format(Number(amount))

/** The narrow symbol of a currency in a locale, like `$` or `€`, for a price field's leading text */
export const currencySymbol = (currencyCode: string, locale?: string) =>
  formatter(currencyCode, locale, 'narrowSymbol')
    .formatToParts(0)
    .find(part => part.type === 'currency')?.value ?? currencyCode.toUpperCase()

/** The digits of a currency's minor unit, like 2 for `eur` and 0 for `jpy` */
export const currencyDigits = (currencyCode: string) =>
  formatter(currencyCode, 'en', 'symbol').resolvedOptions().maximumFractionDigits ?? 2

/**
 * Amounts rounded to `digits`, whose sum is `total` rounded the same way, for rows that must add up to a total shown
 * below them. Medusa computes tax and percentage discounts to many decimals, so rounding each row on its own can miss the
 * total by a cent: that cent goes to the rows that rounding moved the most, at most one per row
 */
export const roundToTotal = (amounts: number[], total: number, digits: number) => {
  const scale = 10 ** digits
  const exact = amounts.map(amount => amount * scale)
  const rounded = exact.map(value => Math.round(value))
  let missing = Math.round(total * scale) - rounded.reduce((sum, value) => sum + value, 0)

  // The rows rounded furthest from the side the sum is missing, first
  const order = exact
    .map((value, index) => ({ index, error: (value - rounded[index]!) * Math.sign(missing) }))
    .filter(row => row.error > 0)
    .sort((a, b) => b.error - a.error)

  for (const { index } of order) {
    if (!missing) break

    rounded[index]! += Math.sign(missing)
    missing -= Math.sign(missing)
  }

  return rounded.map(value => value / scale)
}
