import { z } from 'zod'

// The shape of `content/menus.yml`, the store's navigation. `content.config.ts` gives it to Nuxt Content, which types the
// query with it, and `modules/menus.ts` checks the file against it when the storefront starts or is built

// A label in each language it's translated to, like `{ en: Men, fr: Homme }`. A market whose language is missing shows
// the label of the default market's language, or else the first one
const label = z.record(
  z.string().regex(/^[a-z]{2}$/, 'Expected a two-letter language code, like `en`'),
  z.string().trim().min(1, 'Expected a label')
).refine(labels => Object.keys(labels).length > 0, 'Expected a label in at least one language')

// A path of the store without the market's prefix, like `/collections/men`, which links add for the visitor's market, or
// an absolute URL to another site
const to = z.string().regex(/^(\/|https?:\/\/)/, 'Expected a path starting with `/`, like `/collections/men`, or an `https://` URL')

const link = z.strictObject({ label, to })

// Up to three levels: the header shows an item, its sub-items and theirs, like the mega menu's links panel
const subItem = link.extend({ children: z.array(link).optional() })

const item = link.extend({ children: z.array(subItem).optional() })

export const menusSchema = z.strictObject({
  // The header's menu, also shown in the mobile menu
  'main-menu': z.array(item),
  // The footer's policies column, a list of links
  'footer': z.array(link)
})

export type Menus = z.infer<typeof menusSchema>
