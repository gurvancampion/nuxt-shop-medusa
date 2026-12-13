import type { NuxtApp } from '#app'

/**
 * What a menu item points to, so the mega menu knows which panel to render:
 * - `collection`: a single collection (`/collections/:handle`)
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
 * The items of a menu, like `main-menu` for the header or `footer`. Empty until the menus are read from a data file
 */
export const useMenu = async (_handle: string) => ({
  data: ref<MenuItem[]>([])
})
