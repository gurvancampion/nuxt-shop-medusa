/**
 * Whether a URL is checkout's: `/checkout` and anything under it, in the default market or a market's prefix, like
 * `/fr-fr/checkout/confirmation/order_01…`, with or without a query, a hash or a trailing slash, and whether a page
 * matches it or not. For what must hold on every checkout URL, its 404s included, where a route's `meta` isn't there:
 * no agent tool and checkout's layout, see `app/layouts/checkout.vue`, and `no-store`, see `server/plugins/cache.ts`.
 * In any letter case, like the router's matching
 */
export const isCheckoutPath = (url: string) => /^\/(?:[a-z]{2,3}-[a-z]{2}\/)?checkout(?:[/?#]|$)/i.test(url)
