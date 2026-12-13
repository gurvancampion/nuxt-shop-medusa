import type { NuxtApp } from '#app'
import type { Menus } from '#shared/menus'

import { defaultMarket } from '#markets'
import { hasProtocol, parseURL } from 'ufo'

/**
 * What a menu item points to, so the mega menu knows which panel to render:
 * - `collection`: a single collection or category (`/collections/:handle`)
 * - `products`: every product (`/collections/all`)
 * - `collections`: the collection list (`/collections`), which has no page and only opens its panel
 * - `blog`: a blog (`/blogs/:handle`)
 * - `link`: anything else, rendered as a plain link or a list of its sub-items
 */
export type MenuItemKind = 'collection' | 'products' | 'collections' | 'blog' | 'link'

export interface MenuItem {
  label: string
  to: string
  kind: MenuItemKind
  handle?: string
  children: MenuItem[]
}

/** A menu of `content/menus.yml`: `main-menu` for the header and the mobile menu, `footer` for the footer */
export type MenuHandle = keyof Menus

type MenuEntry = Menus['main-menu'][number]

const classify = (path: string): Pick<MenuItem, 'kind' | 'handle'> => {
  const [type, handle, rest] = parseURL(path).pathname.split('/').filter(Boolean)

  if (type === 'collections' && !handle) return { kind: 'collections' }
  if (type === 'collections' && handle === 'all' && !rest) return { kind: 'products' }
  if (type === 'collections' && handle && !rest) return { kind: 'collection', handle }
  if (type === 'blogs' && handle && !rest) return { kind: 'blog', handle }

  return { kind: 'link' }
}

/**
 * The link to the page of a menu item, listed first in its panel or among its sub-items,
 * `undefined` when it points nowhere, like a `#` placeholder
 */
export const useMenuItemLink = () => {
  const { t } = useI18n()

  return (item: MenuItem) => {
    if (!item.to || item.to.startsWith('#')) return

    switch (item.kind) {
      case 'collection': return { label: t('megaMenu.shopAll', { title: item.label }), to: item.to }
      case 'products':
      case 'collections': return { label: t('megaMenu.allProducts'), to: item.to }
      default: return { label: t('megaMenu.viewAll'), to: item.to }
    }
  }
}

/**
 * Keeps the data of a lazily mounted component in the payload once it is fetched,
 * so it shows instantly when the component mounts again instead of being fetched on every mount.
 */
export const keepCachedData = (key: string, nuxtApp: NuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]

/**
 * The items of a menu of `content/menus.yml`, in the market's language and with its URL prefix
 */
export const useMenu = async (handle: MenuHandle) => {
  const { language } = useLocalization()
  const localePath = useLocalePath()
  const router = useRouter()

  // Both menus in every language, read once on the server. They stay in the payload, so the browser never queries
  // Nuxt Content, which would download its database and an SQLite build to run it
  const { data: menus } = await useAsyncData('menus', async () => {
    const file = await queryCollection('menus').first()

    return { 'main-menu': file?.['main-menu'] ?? [], 'footer': file?.footer ?? [] } satisfies Menus
  }, {
    getCachedData: keepCachedData
  })

  // The market's language, else the default market's, else the first one written
  const translate = (label: Record<string, string>) => label[language.value] ?? label[defaultMarket.language] ?? Object.values(label)[0] ?? ''

  const toItem = (entry: MenuEntry): MenuItem => {
    // An external link, or a path the app has no page for, like a server route, keeps its URL as is
    const external = hasProtocol(entry.to)
    const target = external ? { kind: 'link' as const } : classify(entry.to)

    let to = external || !router.resolve(entry.to).matched.length ? entry.to : localePath(entry.to)

    // Without a page of its own, the collection list falls back to every product, like `server/middleware/collections.ts`
    if (target.kind === 'collections') to = localePath('/collections/all')

    return {
      label: translate(entry.label),
      to,
      ...target,
      children: entry.children?.map(toItem) ?? []
    }
  }

  return {
    data: computed(() => menus.value?.[handle].map(toItem) ?? [])
  }
}
