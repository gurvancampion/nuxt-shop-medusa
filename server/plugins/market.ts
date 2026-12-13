// The market of each request, for `useMedusa(event)` and the server routes. A page's market is in its URL, like
// `/fr-fr/products/...`. Discount links and the storefront's API routes have no market in their URL, they read it from
// the market cookie the browser keeps on the market of the page, see `useMarketCookie`. Anything else is in the
// default market
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    const { pathname } = getRequestURL(event)

    const [, segment] = pathname.split('/')

    const code = segment === 'api' || segment === 'discount' ? getCookie(event, 'market') : segment

    event.context.market = resolveMarket(code, useAppConfig(event).store.locales)
  })
})
