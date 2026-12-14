// A private page's path written another way than its own, like `/%63heckout`, `//checkout/x`, `/\checkout`,
// `/%66r-fr/checkout` or `/fr-fr//cart`, is redirected to the path the server reads, see `normalizePath`. Without
// this, the server rendered checkout for `/%63heckout` and the browser's router, which reads the path as written,
// hydrated a 404 with the store's header and its agent tools. The page then has one URL, on the server and in the
// browser. A double-encoded path, like `/%2563heckout`, isn't another way of writing one: it isn't redirected.
//
// Only the private pages, account, cart, search and checkout, see `isPrivatePath`: what checkout promises, no agent
// tool and `no-store`, holds on whatever URL reaches it. Other pages are the same for every visitor
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return

  // The path as the browser sent it: h3 has already decoded `event.path`, which is how the server routes it
  const raw = event.node.req.originalUrl || event.node.req.url || event.path
  const index = raw.indexOf('?')
  const pathname = index < 0 ? raw : raw.slice(0, index)
  const query = index < 0 ? '' : raw.slice(index)

  // A decoded `?` or `#` becomes the query or the hash the server read it as, a character a URL can't hold as it is,
  // like `<` or `"`, goes back to its escape. Written this way, a path is its own redirect, so nothing loops
  const target = normalizePath(pathname).replace(/[^\w\-.~!$&'()*+,;=:@/?#%]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)

  if (target === pathname || !isPrivatePath(target)) return

  setResponseHeaders(event, { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })

  return sendRedirect(event, `${target}${query}`, 308)
})
