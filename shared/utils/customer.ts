import type { CountryCode } from '#shopify/customer-account'

import { z } from 'zod'

const optionalText = (max: number) => z
  .string()
  .trim()
  .max(max)
  .optional()

// Every country an address can be in, from the Customer Account API `CountryCode` enum. The storefront's
// available countries only cover its markets, while a customer can live anywhere
export const countryCodes = `AC AD AE AF AG AI AL AM AN AO AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PS PT PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW`.split(' ') as CountryCode[]

export const customerOrdersInputSchema = z.object({
  first: z.number().min(1).max(50).default(10)
})

export const customerOrderInputSchema = z.object({
  id: z.string().min(1).transform(value => `gid://shopify/Order/${value}`)
})

export const customerAddressesInputSchema = z.object({
  first: z.number().min(1).max(50).default(20)
})

export const customerUpdateInputSchema = z.object({
  firstName: optionalText(255).transform(value => value || undefined),
  lastName: optionalText(255).transform(value => value || undefined)
})

export const customerAddressInputSchema = z.object({
  firstName: optionalText(255),
  lastName: optionalText(255),
  company: optionalText(255),
  address1: z.string().trim().min(1).max(255),
  address2: optionalText(255),
  city: z.string().trim().min(1).max(255),
  // Optional since some countries have no postal codes, Shopify checks it against the country
  zip: optionalText(32),
  countryCode: z.string().trim().length(2).toUpperCase().transform(code => code as CountryCode),
  zoneCode: optionalText(32),
  phoneNumber: optionalText(32)
})

export const customerAddressCreateInputSchema = z.object({
  address: customerAddressInputSchema,
  defaultAddress: z.boolean().optional()
})

export const customerAddressUpdateInputSchema = z.object({
  addressId: z.string().min(1),
  address: customerAddressInputSchema.optional(),
  defaultAddress: z.boolean().optional()
})

export const customerAddressDeleteInputSchema = z.object({
  addressId: z.string().min(1)
})
