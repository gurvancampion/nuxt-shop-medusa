/**
 * `/account` and the pages under it, `/cart` and `/search`, in the default market or a market's prefix, like
 * `/fr-fr/account/orders` or `/fr-fr/search?q=robe`, and checkout's URLs, see `isCheckoutPath`: the paths of the
 * `no-store` rules in `routeRules`. However they're written, see `normalizePath`, like `/%61ccount/x` or `/fr-fr//cart`
 */
export const isPrivatePath = (url: string) => isCheckoutPath(url)
  || /^\/(?:[a-z]{2,3}-[a-z]{2}\/)?(?:account(?:[/?#]|$)|cart(?:[/?#]|$)|search(?:[?#]|$))/i.test(normalizePath(url, { slashes: true }))
