import type { MaybeRefOrGetter } from 'vue'

type JsonLd = Record<string, unknown>

// Structured data needs absolute URLs, so they start from the configured site URL like the canonical does
export const useAbsoluteUrl = () => {
  const { baseUrl } = useRuntimeConfig().public.i18n
  const origin = (typeof baseUrl === 'string' && baseUrl) || useRequestURL().origin

  return (path: string) => new URL(path, origin).href
}

// The title gets the store's name, and the same title and description go to the link previews
export const usePageSeo = (input: {
  title: MaybeRefOrGetter<string | null | undefined>
  description?: MaybeRefOrGetter<string | null | undefined>
  image?: MaybeRefOrGetter<string | null | undefined>
  type?: 'website' | 'article'
}) => {
  const { shopify: { shopName } } = useAppConfig()

  const title = () => toValue(input.title) || undefined
  const description = () => toValue(input.description) || undefined

  useSeoMeta({
    title: () => [...new Set([title(), shopName])].filter(Boolean).join(' | '),
    ogTitle: title,
    description,
    ogDescription: description,
    ogImage: () => toValue(input.image) || undefined,
    ogType: input.type
  })
}

// One `<script type="application/ld+json">` per key, so a page can replace what the layout set
export const useJsonLd = (key: string, input: MaybeRefOrGetter<JsonLd | JsonLd[] | undefined>) => {
  useHead(() => {
    const data = toValue(input)

    if (!data) return {}

    const graph = [data].flat()

    return {
      script: [{
        key: `ld-${key}`,
        type: 'application/ld+json',
        // `<` is escaped so a title or a description can never close the script tag
        innerHTML: JSON.stringify({ '@context': 'https://schema.org', ...graph.length > 1 ? { '@graph': graph } : graph[0] }).replace(/</g, '\\u003c')
      }]
    }
  })
}

export const toBreadcrumbList = (items: Array<{ label?: string, to?: string }>, absolute: (path: string) => string, current: string): JsonLd => ({
  '@type': 'BreadcrumbList',
  'itemListElement': items.filter(item => item.label).map((item, index) => ({
    '@type': 'ListItem',
    'position': index + 1,
    'name': item.label,
    'item': absolute(item.to ?? current)
  }))
})

// The products shown on a collection or a search page, in their order on the page
export const toItemList = <T extends { title: string }>(items: T[], url: (item: T) => string): JsonLd => ({
  '@type': 'ItemList',
  'numberOfItems': items.length,
  'itemListElement': items.map((item, index) => ({
    '@type': 'ListItem',
    'position': index + 1,
    'url': url(item),
    'name': item.title
  }))
})
