# Nuxt Shop Template

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

Shopify storefront with products, collections, search with filters, cart, customer accounts and blogs. Built using [Nuxt UI](https://ui.nuxt.com) components on top of [Nuxt Shopify](https://shopify.nuxtjs.org) and Shopify's Hydrogen library.

- [Live demo](https://shop-template.nuxt.dev/)
- [Documentation](https://ui.nuxt.com/docs/getting-started/installation/nuxt)

> This template started in [nuxt-modules/shopify](https://github.com/nuxt-modules/shopify) by [@freb97](https://github.com/freb97).

## Features

- **Shopify's standard paths**: Products, collections, search, cart, blogs, pages and policies at the paths Shopify links to, plus `/discount/<code>` links
- **Customer accounts**: Profile, addresses and order history through the Customer Account API
- **Markets and i18n**: Languages and countries come from your store's markets, with the template's own text translated by Nuxt i18n
- **SEO**: Canonical and `hreflang` links, Open Graph tags, JSON-LD, and a sitemap and `robots.txt` for every market
- **Markdown for agents**: Every product, collection, page, policy and article as markdown, with an `llms.txt` index
- **Shopping assistant**: A chat that searches the store, fills the cart and filters what the visitor sees through the page's WebMCP tools, in browsers that support WebMCP
- **Analytics and consent**: Shopify analytics and a cookie banner through the Customer Privacy API
- **Image optimization**: Product images served through the Shopify provider of Nuxt Image
- **Typed GraphQL**: Storefront and Customer Account operations typed by the module's codegen, with a GraphQL explorer in development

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

Without any configuration, the template runs on the sample catalog of [mock.shop](https://mock.shop), so `pnpm dev` works without a Shopify account. mock.shop has no customer accounts and no search filters, so the account menu and the filters stay hidden until you connect your own store.

To try another catalog of mock.shop, [choose one](https://mock.shop/guides/#choose) and set `MOCK_SHOP_CATALOG` to the subdomain of its API URL. For example, `vesna` for `https://vesna.mock.shop/api`:

```bash
MOCK_SHOP_CATALOG=vesna pnpm dev
```

### Connect your store

The template uses your store instead of mock.shop as soon as a Storefront API token is set. This is decided when the app is built, so restart the dev server after changing `.env`, and set the variables where you build in production.

If your store has the [Hydrogen](https://apps.shopify.com/hydrogen) sales channel, link this project to one of its storefronts and pull its variables into `.env`:

```bash
npx shopify hydrogen link
npx shopify hydrogen env pull
```

The template reads the variables Hydrogen writes: `PUBLIC_STORE_DOMAIN`, `PUBLIC_STOREFRONT_API_TOKEN`, `PUBLIC_STOREFRONT_ID` and `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`.

Otherwise, copy `.env.example` to `.env` and fill in your store name and the public access token of your [Storefront API](https://shopify.nuxtjs.org/essentials/setup-shopify) app:

```bash
NUXT_SHOPIFY_NAME="your-store"
NUXT_SHOPIFY_CLIENTS_STOREFRONT_PUBLIC_ACCESS_TOKEN="..."
NUXT_SHOPIFY_STOREFRONT_ID="..."
```

> [!IMPORTANT]
> Product pages read each variant's `quantityAvailable` to show low stock. Enable the `unauthenticated_read_product_inventory` permission for your token, otherwise every product query fails with `ACCESS_DENIED`.

### Customer accounts

The account menu and pages appear once the client ID of your store's [Customer Account API](https://shopify.nuxtjs.org/essentials/customer-account) is set, either as `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID` from Hydrogen or in `.env`:

```bash
NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_CLIENT_ID="..."
```

In the Customer Account API settings of your Hydrogen or Headless storefront, register your domain so Shopify can send customers back after they sign in:

```text
Callback URI(s):       https://your-domain.com/account/authorize
JavaScript origin(s):  https://your-domain.com
Logout URI:            https://your-domain.com
```

In production, set `NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_SESSION_PASSWORD` to a random secret of at least 32 characters. In development, the module generates one and writes it to `.env`.

Shopify only signs customers in on HTTPS, so sign-in fails on `http://localhost:3000`. To test it locally, install a trusted certificate once and start the dev server with HTTPS:

```bash
npx hydrogen certs install
pnpm dev:https
```

The `localHttps` plugin of `@shopify/hydrogen` then serves the app on `https://local.tryhydrogen.dev:5173`. When the [Shopify CLI](https://shopify.dev/docs/api/shopify-cli) is installed, the plugin registers this origin's URLs in the Customer Account API settings and links the project first if needed. Without it, add the URLs the plugin prints to the settings yourself.

### Markets and languages

The template reads your store's markets when it builds and creates a locale for each country and language. The default one has no prefix and the others get one, like `/de-de`. A language is only offered when `i18n/locales` has a translation file named after its lowercase Shopify language code. `en`, `de`, `es`, `fr` and `it` are included, so add a file like `nb.json` for any other language your store sells in.

Languages with a region, like `PT_BR` or `ZH_TW`, don't fit the `<language>-<country>` locale codes, so the build skips them with a warning.

### Home page

The hero carousel shows the four collections with the widest images, and the next ones fill the panels below. On a phone, a landscape image only shows its middle in the tall hero. To show another image on portrait screens, add a collection metafield definition in your Shopify admin:

```text
Name:        Portrait image
Namespace:   custom
Key:         portrait_image
Type:        File, images only
Storefront:  Read access
```

Then pick a portrait image for each collection of the hero, at least 1500 pixels wide. A 9:16 image fits the hero best. Collections without one keep their landscape image. The search uses it for its square thumbnails too.

### SEO and agents

Canonical, `hreflang`, sitemap and `robots.txt` URLs need the public URL of your storefront. On Vercel, the production domain is used, and preview deployments use their branch URL. On other hosts, or to use another domain, set `NUXT_PUBLIC_SITE_URL` at build time.

The sitemap and `robots.txt` come from [@nuxtjs/sitemap](https://nuxtseo.com/docs/sitemap) and [@nuxtjs/robots](https://nuxtseo.com/docs/robots), with one sitemap per market. Products, collections, pages, articles and policies are read from Shopify's sitemap API in `server/api/__sitemap__/urls.ts`. The cart, account and search pages, and collections with a sort or more than one filter, are disallowed and marked `noindex`. Change those paths in the `robots` key of `nuxt.config.ts`. Vercel preview deployments are marked `noindex` entirely.

Every product, collection, page, policy and article is also available as markdown through [nuxt-agent-discovery](https://github.com/benjamincanac/nuxt-agent-discovery). Append `.md` to a URL, send `Accept: text/markdown`, or start from `/llms.txt`. Prices follow the market of the URL, so `/de-de/products/sweatpants.md` is in euros.

### WebMCP and the assistant

[WebMCP](https://webmachinelearning.github.io/webmcp/) lets a page offer tools to AI agents in the browser. The template offers its own through Nuxt's `experimental.webmcp`, like choosing a product's options, adding it to the cart, filtering a collection or applying a discount code, and Hydrogen adds Shopify's tools for the catalog, the cart and the checkout.

> [!IMPORTANT]
> WebMCP is experimental and only available in Chrome, behind a flag or an origin trial. Anywhere else, no tool registers and the assistant's button stays hidden.

To try them locally, enable `chrome://flags/#enable-webmcp-testing` in Chrome and relaunch it, or start it with `--enable-features=WebMCP`.

To offer them to your visitors without the flag, [register your domain for the WebMCP origin trial](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241) and replace the token in `app.head` of `nuxt.config.ts`. The template's token only works on `shop-template.nuxt.dev`, and tokens expire, so renew yours before it does.

The assistant's model runs in `server/api/assistant.post.ts`, through the [Vercel AI Gateway](https://vercel.com/ai-gateway), and the page's tools run in the visitor's tab. On Vercel, the gateway authenticates with your project's OIDC token. Elsewhere, and in development, set `AI_GATEWAY_API_KEY` in `.env`. Every conversation is billed to your gateway account. On Vercel, [BotID](https://vercel.com/docs/botid) rejects requests that don't come from a browser. Each conversation is capped at 40 messages and each reply at 12 tool calls, and the limits of a request are in `shared/utils/assistant.ts`. For a store in production, add a [rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) on `/api/assistant` in the Vercel Firewall as well.

### Caching and prefetching

The homepage of each market and the product, collection, page, policy and blog pages are the same HTML for every visitor. Their cookies never reach the server: the cart count and the account menu load in the browser. The rules live in `nuxt.config.ts` and `server/plugins/cache.ts`.

These pages are cached on the CDN for an hour and rendered again in the background, so visitors rarely wait for a render. The Storefront API responses they read are cached for an hour too, so a change in Shopify can take up to about two hours to show. Each query string is cached on its own, tracking parameters like `utm_source` or `gclid` included, so each of them costs one render. The browser keeps them for two minutes, so a page cached before a deploy doesn't point at its old code for long.

A navigation reads the data of the next page from its `_payload.json`, which is cached like the page. Links load it when a visitor hovers, focuses or touches them, with the page's code and its largest image, and the browser keeps it until the click.

## Development Server

Start the development server on `http://localhost:3000`:

```bash
pnpm dev
```

The GraphQL explorer for the Storefront API is available at `http://localhost:3000/_explorer/storefront`.

## Production

Build the application for production:

```bash
pnpm build
```

Locally preview production build:

```bash
pnpm preview
```

Set your environment variables on your host before building. Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Renovate integration

Install [Renovate GitHub app](https://github.com/apps/renovate/installations/select_target) on your repository and you are good to go.
