import type { NuxtApp } from '#app'
import type { MenuItemKind as MenuKind } from '#shared/menu-kind'
import type { Menus } from '#shared/menus'

import { defaultMarket } from '#markets'
import { classifyMenuLink, menuLabel } from '#shared/menu-kind'
import { hasProtocol } from 'ufo'

/** What a menu item points to, see `classifyMenuPath` */
export type MenuItemKind = MenuKind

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

  // Both menus in every language, read on the server render by `app/plugins/menus.server.ts`
  const menus = useState<Menus | undefined>('menus')

  // The market's language, else the default market's, else the first one written
  const translate = (label: Record<string, string>) => menuLabel(label, language.value, defaultMarket.language)

  const toItem = (entry: MenuEntry): MenuItem => {
    // An external link, or a path the app has no page for, like a server route, keeps its URL as is
    const target = classifyMenuLink(entry.to)

    let to = hasProtocol(entry.to) || !router.resolve(entry.to).matched.length ? entry.to : localePath(entry.to)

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
