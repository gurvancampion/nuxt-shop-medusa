const LOCALIZED = ['/cart', '/account', '/search']

const DISALLOWED = [
  '/checkout',
  '/discount/',
  '/collections/*sort_by*',
  '/*/collections/*sort_by*',
  '/collections/*filter*&*filter*',
  '/*/collections/*filter*&*filter*'
]

export default defineEventHandler((event) => {
  const siteUrl = getSiteUrl(event)
  const localized = getSiteLocales().flatMap(({ prefix }) => LOCALIZED.map(path => `${prefix}${path}`))

  setResponseHeaders(event, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': `public, max-age=${60 * 60 * 24}`
  })

  return [
    'User-agent: *',
    ...[...localized, ...DISALLOWED].map(path => `Disallow: ${path}`),
    '',
    'User-agent: adsbot-google',
    ...localized.map(path => `Disallow: ${path}`),
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`
  ].join('\n')
})
