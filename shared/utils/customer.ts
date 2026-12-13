// Addresses as Medusa stores them, for the account and for checkout. A customer's saved address, a cart's and an
// order's share these fields: `country_code` is a lower-case ISO 3166-1 code like `fr`, `province` a lower-case
// ISO 3166-2 code like `us-ca`

/** The fields of an address the address form edits */
export interface AddressInput {
  first_name?: string | null
  last_name?: string | null
  company?: string | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  postal_code?: string | null
  province?: string | null
  country_code?: string | null
  phone?: string | null
}

/** An address as the address form gives it: every field it edits, trimmed, `null` when empty, as Medusa takes them */
export type AddressOutput = Required<AddressInput> & { address_1: string, city: string, country_code: string }

/** The longest value of each field, like the database's text columns would accept, so a typo can't fill a page */
export const ADDRESS_MAX_LENGTH = 255

/**
 * The fields the address form edits, picked from a saved, cart or order address, `null` when missing. For filling the
 * form from a saved address, or sending one to a cart
 */
export const pickAddress = (address?: AddressInput | null): Required<AddressInput> => ({
  first_name: address?.first_name ?? null,
  last_name: address?.last_name ?? null,
  company: address?.company ?? null,
  address_1: address?.address_1 ?? null,
  address_2: address?.address_2 ?? null,
  city: address?.city ?? null,
  postal_code: address?.postal_code ?? null,
  province: address?.province ?? null,
  country_code: address?.country_code ?? null,
  phone: address?.phone ?? null
})

/** A subdivision code as people write it, like `CA`, the part of an ISO 3166-2 code after the country */
export const provinceLabel = (province?: string | null, countryCode?: string | null) => {
  if (!province) return undefined

  const prefix = countryCode ? `${countryCode.toLowerCase()}-` : undefined

  return (prefix && province.toLowerCase().startsWith(prefix) ? province.slice(prefix.length) : province).toUpperCase()
}

// An ISO 3166-2 code: the country's ISO 3166-1 alpha-2 code, a hyphen, then the subdivision's own code of one to three
// letters or digits, like `us-ca` or `fr-75`. People write the subdivision's part alone, like `CA`
const PROVINCE_CODE = /^(?:([a-z]{2})-)?([a-z0-9]{1,3})$/i

/**
 * What is wrong with a subdivision code typed for a country, like `CA` or `us-ca` for `us`: `zoneInvalid` when it isn't
 * a code, `zoneCountry` when it is another country's, like `fr-75` for `us`. Nothing when it is right
 */
export const provinceError = (value: string, countryCode?: string | null): 'zoneInvalid' | 'zoneCountry' | undefined => {
  const match = PROVINCE_CODE.exec(value.trim())

  if (!match) return 'zoneInvalid'
  if (match[1] && countryCode && match[1].toLowerCase() !== countryCode.toLowerCase()) return 'zoneCountry'
}

/**
 * The ISO 3166-2 code Medusa stores for a subdivision code like `CA` in a country like `us`: `us-ca`. A whole code
 * like `us-ca` is taken as it is. A value `provinceError` rejects, like another country's code, is only lower-cased:
 * validate it first
 */
export const toProvinceCode = (value?: string | null, countryCode?: string | null) => {
  const code = value?.trim().toLowerCase()

  if (!code) return null

  const match = PROVINCE_CODE.exec(code)
  const country = countryCode?.toLowerCase()

  if (!match || !country || (match[1] && match[1] !== country)) return code

  return `${country}-${match[2]}`
}

// Countries that write the postal code after the city and the province, like `Portland, OR 97205`, or on a line of its
// own, like `London` then `SW1A 1AA`. Everywhere else it comes first, like `75001 Paris`
const CITY_FIRST = new Set(['us', 'ca', 'au'])
const POSTAL_CODE_LINE = new Set(['gb', 'ie'])

/**
 * The lines of an address as it is written on a parcel, without the name, in a language like `fr` for the country's
 * name. Empty fields leave no blank line
 */
export const addressLines = (address: AddressInput, language: string) => {
  const country = address.country_code?.toLowerCase()
  const province = provinceLabel(address.province, country)
  const join = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' ')

  const locality = country && CITY_FIRST.has(country)
    ? [join([address.city, province].filter(Boolean).join(', '), address.postal_code)]
    : country && POSTAL_CODE_LINE.has(country)
      ? [join(address.city, province), address.postal_code]
      : [join(address.postal_code, address.city), province]

  let countryName: string | undefined

  try {
    countryName = country ? new Intl.DisplayNames([language], { type: 'region' }).of(country.toUpperCase()) : undefined
  } catch {
    countryName = country?.toUpperCase()
  }

  return [address.company, address.address_1, address.address_2, ...locality, countryName].filter((line): line is string => !!line)
}

/** The name on an address, like `Ada Lovelace` */
export const addressName = (address: Pick<AddressInput, 'first_name' | 'last_name'>) =>
  [address.first_name, address.last_name].filter(Boolean).join(' ')
