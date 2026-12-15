// Apart from `useListing`, so `app.vue`, which reads it on every page, doesn't bring the listings into every page

/**
 * The page of a collection listing its canonical, `og:url` and `hreflang` URLs keep, see `app.vue`, with the path it was
 * rendered for. Set by `useListing`, only for a later page of the listing in its default order without filters, the
 * page it rendered: any other `page` in the URL, and any other page of the store, gets the URL without a query
 */
export const useCanonicalPage = () => useState<{ path: string, page: number } | undefined>('canonical-page', () => undefined)
