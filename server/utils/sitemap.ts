import type { H3Event } from 'h3'

export const SITEMAP_TYPES = {
  products: 'PRODUCT',
  collections: 'COLLECTION',
  pages: 'PAGE',
  blogs: 'BLOG'
} as const

const escapeXml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll('\'', '&apos;')

export const toXml = (tag: 'sitemapindex' | 'urlset', entries: Array<{ loc: string, lastmod?: string, alternates?: Array<{ hreflang: string, href: string }> }>) => {
  const item = tag === 'urlset' ? 'url' : 'sitemap'
  const xhtml = entries.some(entry => entry.alternates?.length) ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<${tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${xhtml}>`,
    ...entries.map(({ loc, lastmod, alternates }) => [
      `  <${item}><loc>${escapeXml(loc)}</loc>`,
      lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : '',
      ...(alternates ?? []).map(({ hreflang, href }) => `<xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}"/>`),
      `</${item}>`
    ].join('')),
    `</${tag}>`
  ].join('\n')
}

export const getSiteUrl = (event: H3Event) => useRuntimeConfig(event).public.i18n.baseUrl || getRequestURL(event).origin

export const getSiteLocales = () => {
  const { defaultLocale, locales } = useRuntimeConfig().public.i18n

  return (locales as Array<{ code: string, language?: string }>).map(({ code, language }) => ({
    hreflang: language ?? code,
    prefix: code === defaultLocale ? '' : `/${code}`
  }))
}

export const localizeEntries = (siteUrl: string, entries: Array<{ path: string, lastmod?: string }>) => {
  const locales = getSiteLocales()

  return entries.flatMap(({ path, lastmod }) => {
    const alternates = locales.length > 1
      ? [
          ...locales.map(({ hreflang, prefix }) => ({ hreflang, href: `${siteUrl}${prefix}${path}` })),
          { hreflang: 'x-default', href: `${siteUrl}${path}` }
        ]
      : undefined

    return locales.map(({ prefix }) => ({ loc: `${siteUrl}${prefix}${path}`, lastmod, alternates }))
  })
}
