import { hasProtocol, parseURL } from 'ufo'

// What a menu item of `content/menus.yml` points to, read from its path alone. The header's `useMenu()` and the server
// routes, like the markdown pages for agents, tell the items apart the same way. Kept apart from `shared/menus.ts`,
// whose schema would bring zod into the pages' scripts

/**
 * What a menu item points to, so the mega menu knows which panel to render:
 * - `collection`: a single collection or category (`/collections/:handle`)
 * - `products`: every product (`/collections/all`)
 * - `collections`: the collection list (`/collections`), which has no page and only opens its panel
 * - `blog`: a blog (`/blogs/:handle`)
 * - `link`: anything else, rendered as a plain link or a list of its sub-items
 */
export type MenuItemKind = 'collection' | 'products' | 'collections' | 'blog' | 'link'

/** What a path of the store points to, like `{ kind: 'collection', handle: 'men' }` for `/collections/men` */
export const classifyMenuPath = (path: string): { kind: MenuItemKind, handle?: string } => {
  const [type, handle, rest] = parseURL(path).pathname.split('/').filter(Boolean)

  if (type === 'collections' && !handle) return { kind: 'collections' }
  if (type === 'collections' && handle === 'all' && !rest) return { kind: 'products' }
  if (type === 'collections' && handle && !rest) return { kind: 'collection', handle }
  if (type === 'blogs' && handle && !rest) return { kind: 'blog', handle }

  return { kind: 'link' }
}

/** A menu item's `to`, external links being plain links whatever their path */
export const classifyMenuLink = (to: string) => hasProtocol(to) ? { kind: 'link' as const } : classifyMenuPath(to)

/** A menu entry as `content/menus.yml` writes it, see `shared/menus.ts` */
interface MenuEntry {
  label: Record<string, string>
  to: string
  children?: MenuEntry[]
}

/** A menu item in one language, with what it points to and its path as written, without the market's prefix */
export interface MenuLink {
  label: string
  to: string
  kind: MenuItemKind
  handle?: string
  children: MenuLink[]
}

/**
 * The label of a menu item in a language: the language's, else the default language's, else the first one written,
 * like the header shows it
 */
export const menuLabel = (label: Record<string, string>, language: string, defaultLanguage: string) =>
  label[language] ?? label[defaultLanguage] ?? Object.values(label)[0] ?? ''

/**
 * The items of a menu in a language, told apart like the header does, for the server, which has no router: paths stay
 * as written. `catalogSections` takes them to find the departments
 */
export const toMenuLinks = (entries: MenuEntry[] | undefined, language: string, defaultLanguage: string): MenuLink[] =>
  (entries ?? []).map(entry => ({
    label: menuLabel(entry.label, language, defaultLanguage),
    to: entry.to,
    ...classifyMenuLink(entry.to),
    children: toMenuLinks(entry.children, language, defaultLanguage)
  }))
