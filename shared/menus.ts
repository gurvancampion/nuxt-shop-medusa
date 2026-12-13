import { z } from 'zod'

// The shape of `content/menus.yml`, the store's navigation. `content.config.ts` gives it to Nuxt Content, which types the
// query with it, and `modules/menus.ts` checks the file against it, with the languages of `i18n/locales`, when the
// storefront starts and builds

const missing = (what: string) => (issue: { input: unknown }) => issue.input === undefined ? `Missing ${what}` : undefined

// No whitespace, control character or backslash, in a path or a URL: browsers drop tabs and line breaks from URLs and
// read a backslash as a slash, which could turn a link into one to another site
const safe = String.raw`[^\s\p{Cc}\\]`

// A path of the store with a single leading slash, like `/collections/men`, without the market's prefix, which links
// add for the visitor's market. `//example.com` and `/\example.com` would leave the store
const storePath = new RegExp(String.raw`^/(?![/\\])${safe}*$`, 'u')

// A link to another site. Only HTTPS: an `http://` link would send shoppers from the store to a page browsers mark as
// not secure, and the store's own pages are linked by path. No user name: `https://store.example@other.example` goes
// to `other.example`
const httpsUrl = new RegExp(String.raw`^https://[^\s\p{Cc}\\/?#@]+(?:[/?#]${safe}*)?$`, 'u')
const externalUrl = (value: string) => httpsUrl.test(value) && URL.canParse(value)

const to = z.string({ error: missing('`to`, a path like `/collections/men` or an `https://` URL') })
  .refine(
    value => storePath.test(value) || externalUrl(value),
    'Expected a path with a single leading slash, like `/collections/men`, or an `https://` URL without a user name, and no whitespace, control character or backslash'
  )

/**
 * The menus' schema. With `languages`, a label in any other language is an error, since no market would show it
 */
export const createMenusSchema = (languages?: readonly string[]) => {
  // A label in each language it's translated to, like `{ en: Men, fr: Homme }`. A market whose language is missing
  // shows the label of the default market's language, or else the first one
  const label = z.record(z.string(), z.string().trim().min(1, 'Expected a label'), { error: missing('`label`, like `{ en: Men, fr: Homme }`') })
    .superRefine((labels, context) => {
      const codes = Object.keys(labels)

      if (!codes.length) context.addIssue({ code: 'custom', message: 'Expected a label in at least one language' })

      for (const code of codes) {
        if (!/^[a-z]{2}$/.test(code)) {
          context.addIssue({ code: 'custom', path: [code], message: 'Expected a two-letter language code, like `en`' })
        } else if (languages && !languages.includes(code)) {
          context.addIssue({ code: 'custom', path: [code], message: `\`i18n/locales\` has no \`${code}.json\`, expected one of ${languages.join(', ')}` })
        }
      }
    })

  // A link without sub-items, which says so when it's given some
  const link = (noChildren: string) => z.strictObject({ label, to }, {
    error: issue => issue.code === 'unrecognized_keys' && issue.keys.includes('children') ? noChildren : undefined
  })

  // Three levels at most: the header shows an item, its sub-items and theirs, like the mega menu's links panel
  const third = link('The main menu has three levels at most')
  const second = z.strictObject({ label, to, children: z.array(third).optional() })
  const first = z.strictObject({ label, to, children: z.array(second).optional() })

  return z.strictObject({
    // The header's menu, also shown in the mobile menu
    'main-menu': z.array(first, { error: missing('`main-menu`, the header\'s list of items') }),
    // The footer's policies column, a list of links
    'footer': z.array(link('Footer items have no sub-items'), { error: missing('`footer`, the footer\'s list of links') })
  }, { error: issue => issue.code === 'invalid_type' ? 'Expected `main-menu` and `footer` lists' : undefined })
}

export const menusSchema = createMenusSchema()

export type Menus = z.infer<typeof menusSchema>
