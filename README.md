# Nuxt Shop Template

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

Shopify storefront with products, collections, search with filters, cart, customer accounts, blogs, analytics and more. Built using [Nuxt UI](https://ui.nuxt.com) components on top of [Nuxt Shopify](https://shopify.nuxtjs.org) and the Hydrogen SDK.

- [Live demo](https://shop-template.nuxt.dev/)
- [Documentation](https://ui.nuxt.com/docs/getting-started/installation/nuxt)

> This template started in [nuxt-modules/shopify](https://github.com/nuxt-modules/shopify) by [@freb97](https://github.com/freb97).

## Features

- **Runs without a store**: Starts on the sample catalog of [mock.shop](https://mock.shop), so it works right after cloning
- **Shopify's standard paths**: Products, collections, search with filters, cart, blogs, pages and policies at the paths Shopify links to, plus `/discount/<code>` links
- **Customer accounts**: Log in with the Customer Account API to view your profile, addresses and order history, once your own store is connected
- **Markets and i18n**: Languages and countries come from your store's markets, with page localizations through Nuxt i18n
- **SEO and agents**: Canonical and `hreflang` links, Open Graph tags, JSON-LD for products, collections and breadcrumbs, a sitemap and `robots.txt` for every market, and markdown versions of every page for AI agents
- **Fast navigation**: Catalog pages cached on the CDN, page data prefetched when a link is hovered, and view transitions from product cards to the product page
- **Analytics and consent**: Shopify analytics and cookie consent through the Customer Privacy API
- **Image optimization**: Product images served through the Shopify provider of Nuxt Image, with the largest one preloaded
- **Typed GraphQL**: Storefront and Customer Account operations are typed by the module's codegen, with a GraphQL explorer in development

## Quick Start

```bash [Terminal]
npm create nuxt@latest -- -t ui/shop
```

## Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-name=shop&repository-url=https%3A%2F%2Fgithub.com%2Fnuxt-ui-templates%2Fshop&demo-url=https%3A%2F%2Fshop-template.nuxt.dev%2F&demo-title=Nuxt%20Shop%20Template&demo-description=A%20Shopify%20storefront%20template%20with%20products%2C%20collections%2C%20cart%20and%20customer%20accounts.)

## Setup

Make sure to install the dependencies:

```bash
pnpm install
```

Out of the box, the template runs on the sample catalog of [mock.shop](https://mock.shop), so `pnpm dev` works without a Shopify account or any configuration. mock.shop has no customer accounts and no search filters, so the account menu, the account pages and the filters stay hidden until you connect your own store.

Any other catalog of mock.shop works too. [Choose one](https://mock.shop/guides/#choose), set `MOCK_SHOP_CATALOG` to its name, which is the subdomain of its API URL like `vesna` for `https://vesna.mock.shop/api`, and restart the dev server:

```bash
MOCK_SHOP_CATALOG=vesna pnpm dev
```

### Connect your own store

The template switches from mock.shop to your store as soon as a Storefront API token is set. It decides when the app is built, so restart the dev server after changing `.env`, and set the variables where you build in production, for example in your Vercel project.

If your store has the [Hydrogen](https://apps.shopify.com/hydrogen) sales channel, link this project to one of its storefronts and pull its variables into `.env`:

```bash
npx shopify hydrogen link
npx shopify hydrogen env pull
```

The template reads the variables Hydrogen writes: `PUBLIC_STORE_DOMAIN`, `PUBLIC_STOREFRONT_API_TOKEN`, `PUBLIC_STOREFRONT_ID` and `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`.

Otherwise, copy `.env.example` to `.env` and fill in the credentials of your store's [Storefront API](https://shopify.nuxtjs.org/essentials/setup-shopify) access token:

```bash
NUXT_SHOPIFY_NAME="..."
NUXT_SHOPIFY_CLIENTS_STOREFRONT_API_VERSION="2026-10"
NUXT_SHOPIFY_CLIENTS_STOREFRONT_PUBLIC_ACCESS_TOKEN="..."
NUXT_SHOPIFY_STOREFRONT_ID="..."
```

> [!NOTE]
> Product pages show low stock from each variant's `quantityAvailable`, so enable the `unauthenticated_read_product_inventory` Storefront API permission for your access token. Without it, every product query fails with `ACCESS_DENIED`.

### Customer accounts

The account menu and pages stay hidden until the client ID of your store's [Customer Account API](https://shopify.nuxtjs.org/essentials/customer-account) is set, either as `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID` from Hydrogen or as:

```bash
NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_API_VERSION="2026-10"
NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_CLIENT_ID="..."
```

Shopify only sends customers back to callback URLs registered for that client, so register your domain's. In development, a session password is generated for you. In production, set `NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_SESSION_PASSWORD` to a random secret of at least 32 characters.

### Markets, SEO and agents

The template builds its languages and countries from your store's markets. A language is only offered when `i18n/locales` has a translation file named after its lowercase Shopify language code (`en.json`, `de.json`, `es.json`, `fr.json` and `it.json` are included), so add one, like `nb.json`, for every other language your store sells in. Languages with a region (`PT_BR`, `PT_PT`, `ZH_CN` and `ZH_TW`) don't fit the template's `<language>-<country>` locale codes, so the build skips them with a warning.

Canonical, `hreflang`, sitemap and `robots.txt` URLs use your production URL on Vercel. Elsewhere, or to use another domain, set `NUXT_PUBLIC_SITE_URL` to the public URL of your storefront at build time.

The sitemap and `robots.txt` come from [@nuxtjs/sitemap](https://nuxtseo.com/docs/sitemap) and [@nuxtjs/robots](https://nuxtseo.com/docs/robots), with one sitemap per market. The products, collections, pages, articles and policies are read from Shopify's sitemap API in `server/api/__sitemap__/urls.ts`. The cart, account and search pages, and collections with a sort or more than one filter, are disallowed in every market and marked `noindex`. Change those paths in the `robots` key of `nuxt.config.ts`. Vercel preview deployments disallow everything and are marked `noindex`, so only production is indexed.

Every product, collection, page, policy and article is also available as markdown for AI agents through [nuxt-agent-discovery](https://github.com/benjamincanac/nuxt-agent-discovery): append `.md` to a URL, send `Accept: text/markdown`, or start from `/llms.txt`. Prices follow the market of the URL, so `/de-de/products/hoodie.md` is in euros. The module also adds the AI crawlers it negotiates with to `robots.txt`.

### Caching and prefetching

Product, collection, page, policy and blog pages are cached on the CDN for a minute and refreshed in the background, as long as the visitor has no cart and is not signed in. The cart then loads in the browser. The homepage is never cached since it can redirect visitors to their market. The rules live in `server/plugins/cache.ts`.

When a visitor hovers, focuses or touches a link to a product or a collection, `app/plugins/prefetch.client.ts` runs that page's Storefront API queries, so the page renders from the browser cache on click. The queries of these pages live in `app/utils/page-data.ts`, which both sides use. Keep them there when you change a page's query, otherwise the prefetch no longer matches what the page asks for.

## Development Server

Start the development server on `http://localhost:3000`:

```bash
pnpm dev
```

The GraphQL explorer for the Storefront API is available at `http://localhost:3000/_explorer/storefront`.

Shopify only signs customers in on HTTPS. To test the customer account locally, install the certificates of the `localHttps` plugin from `@shopify/hydrogen` once with `npx hydrogen certs install`, then start the dev server with:

```bash
pnpm dev:https
```

See the [Customer Account API guide](https://shopify.nuxtjs.org/essentials/customer-account#local-development) for details.

## Production

Build the application for production:

```bash
pnpm build
```

Locally preview production build:

```bash
pnpm preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Renovate integration

Install [Renovate GitHub app](https://github.com/apps/renovate/installations/select_target) on your repository and you are good to go.
