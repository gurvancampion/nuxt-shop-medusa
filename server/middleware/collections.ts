import { parseURL } from 'ufo'

// The store has no page listing its collections, the Collections menu item opens a panel instead.
// Links to `/collections` from Shopify, like menus or emails, land on every product of the market.
export default defineEventHandler((event) => {
  const { pathname, search } = parseURL(event.path)
  const match = pathname.match(/^(\/[a-z]{2}(?:-[a-z]{2})?)?\/collections\/?$/)

  if (match) return sendRedirect(event, `${match[1] ?? ''}/collections/all${search}`, 301)
})
