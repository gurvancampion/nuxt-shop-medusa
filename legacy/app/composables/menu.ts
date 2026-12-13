import type { NuxtApp } from '#app'

import { hasProtocol, parseURL, withoutHost } from 'ufo'

type MenuResource = NonNullable<MenuItemFieldsFragment['resource']>

type RawMenuItem = MenuItemFieldsFragment & { items?: RawMenuItem[] }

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

const resourcePath = (resource: MenuResource) => {
  switch (resource.__typename) {
    case 'Collection': return `/collections/${resource.handle}`
    case 'Product': return `/products/${resource.handle}`
    case 'Page': return `/pages/${resource.handle}`
    case 'Blog': return `/blogs/${resource.handle}`
    case 'Article': return `/blogs/${resource.blog.handle}/${resource.handle}`
  }
}

const classify = (path?: string): Pick<MenuItem, 'kind' | 'handle'> => {
  const [type, handle, rest] = parseURL(path ?? '').pathname.split('/').filter(Boolean)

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

export const useMenu = async (handle: string) => {
  const { params: localization } = useLocalization()
  const localePath = useLocalePath()
  const router = useRouter()

  // The path of a link to the store itself, or `undefined` for an external link or an item without a URL.
  // Shopify prefixes the URLs of a translated menu with its own subfolder, like `/fr/collections`, which `localePath` replaces
  const storePath = (url: string, shopHost: string) => {
    if (!url) return

    const { protocol, host } = parseURL(url)

    if (hasProtocol(url) && !(/^https?:$/.test(protocol ?? '') && (host === shopHost || host?.endsWith('.myshopify.com')))) return

    return withoutHost(url).replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/|$)/i, '') || '/'
  }

  const toItem = (item: RawMenuItem, shopHost: string): MenuItem => {
    const resource = item.resource && resourcePath(item.resource)
    const path = resource ?? storePath(item.url ?? '', shopHost)

    let to = item.url ?? ''

    if (resource) to = localePath(resource)
    else if (path) to = router.resolve(path).matched.length ? localePath(path) : path

    const target = classify(path)

    // Without a page of its own, the collection list falls back to every product, like `server/middleware/collections.ts`
    if (target.kind === 'collections') to = localePath('/collections/all')

    return {
      label: item.title,
      to,
      ...target,
      children: item.items?.map(child => toItem(child, shopHost)) ?? []
    }
  }

  return await useStorefrontData(localizedKey('menu', handle), `#graphql
    query GetNavigation($handle: String!, $language: LanguageCode, $country: CountryCode)
    @inContext(language: $language, country: $country) {
      shop {
        primaryDomain {
          host
        }
      }
      menu(handle: $handle) {
        items {
          ...MenuItemFields
          items {
            ...MenuItemFields
            items {
              ...MenuItemFields
            }
          }
        }
      }
    }
  `, {
    variables: computed(() => ({ handle, ...localization.value })),
    transform: data => data.menu?.items?.map(item => toItem(item, data.shop.primaryDomain.host)) ?? [],
    cache: 'long'
  })
}
