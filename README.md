> [!WARNING]
> **Work in progress: this template is being ported from Shopify to a self-hosted [Medusa](https://medusajs.com) v2 backend.** The plan and its progress are tracked in [the spec](https://github.com/gurvancampion/nuxt-shop-medusa/issues/2). Until the port is done, the pages not ported yet show a placeholder inside the real layout, the Shopify code waiting to be ported lives in `legacy/`, and the rest of this README still describes the original Shopify template.

The demo backend is ready: from the repository root, `docker compose up -d --wait` starts a seeded Medusa on http://localhost:9000, with its admin at http://localhost:9000/app (`admin@example.com` / `supersecret`, local demos only). See [`api/README.md`](api/README.md). The storefront picks up its URL and publishable key by itself; to use another Medusa, set `NUXT_PUBLIC_MEDUSA_BACKEND_URL` and `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` (see `.env.example`) before building, since the markets are read from the backend's regions and locales at build time.

# Nuxt Shop Template

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

Shopify storefront with products, collections, search with filters, cart, customer accounts and blogs. Built using [Nuxt UI](https://ui.nuxt.com) components on top of [Nuxt Shopify](https://shopify.nuxtjs.org) and Shopify's Hydrogen library.

- [Live demo](https://shop-template.nuxt.dev/)
- [Documentation](https://ui.nuxt.com/docs/getting-started/installation/nuxt)

<a href="https://shop-template.nuxt.dev/" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ui.nuxt.com/assets/templates/nuxt/shop-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ui.nuxt.com/assets/templates/nuxt/shop-light.png">
    <img alt="Nuxt Shop Template" src="https://ui.nuxt.com/assets/templates/nuxt/shop-light.png">
  </picture>
</a>

> This template started in [nuxt-modules/shopify](https://github.com/nuxt-modules/shopify) by [@freb97](https://github.com/freb97).

## Features

- **Shopify's standard paths** for products, collections, search, cart, blogs, pages, policies and `/discount/<code>` links
- **Customer accounts** with profile, addresses and order history
- **Markets and i18n** from your store's countries and languages
- **SEO** with `hreflang`, JSON-LD and a sitemap for every market
- **Markdown for agents** with every page as markdown and an `llms.txt` index
- **Shopping assistant** that searches the store and fills the cart through the page's WebMCP tools
- **Analytics and consent** with Shopify analytics and a cookie banner through the Customer Privacy API
- **Typed GraphQL** operations, with a GraphQL explorer in development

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

Without any configuration, the template runs on the sample catalog of [mock.shop](https://mock.shop), which has no customer accounts and no search filters. Set `MOCK_SHOP_CATALOG` to try [another catalog](https://mock.shop/guides/#choose), like `vesna`.

### Connect your store

If your store has the [Hydrogen](https://apps.shopify.com/hydrogen) sales channel, link a storefront and pull its variables into `.env`:

```bash
npx shopify hydrogen link
npx shopify hydrogen env pull
```

Otherwise, copy `.env.example` to `.env` and set the token of your [Storefront API](https://shopify.nuxtjs.org/essentials/setup-shopify) app:

```bash
NUXT_SHOPIFY_NAME="your-store"
NUXT_SHOPIFY_CLIENTS_STOREFRONT_PUBLIC_ACCESS_TOKEN="..."
NUXT_SHOPIFY_STOREFRONT_ID="..."
```

The store is picked when the app builds, so restart the dev server after changing `.env`, and set the variables where you build in production.

> [!IMPORTANT]
> Enable the `unauthenticated_read_product_inventory` permission for your token, product pages read the stock of each variant and fail with `ACCESS_DENIED` without it.

### Customer accounts

Set the client ID of your store's [Customer Account API](https://shopify.nuxtjs.org/essentials/customer-account), which `hydrogen env pull` already does:

```bash
NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_CLIENT_ID="..."
```

Then register your domain in its settings:

```text
Callback URI(s):       https://your-domain.com/account/authorize
JavaScript origin(s):  https://your-domain.com
Logout URI:            https://your-domain.com
```

In production, set `NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_SESSION_PASSWORD` to a random secret of at least 32 characters.

Shopify only signs customers in on HTTPS. To test it locally:

```bash
npx hydrogen certs install
pnpm dev:https
```

The app is then served on `https://local.tryhydrogen.dev:5173`. With the [Shopify CLI](https://shopify.dev/docs/api/shopify-cli) installed, its URLs are registered in the Customer Account API settings for you, otherwise add the ones the dev server prints.

### Markets and languages

Each country and language of your store's markets gets a locale, like `/de-de`, and the default one has no prefix. `en`, `de`, `es`, `fr` and `it` are translated, so add a file named after the lowercase Shopify language code to `i18n/locales` for any other, like `nb.json`. Languages with a region, like `PT_BR`, are skipped.

### Portrait images

On portrait screens, the hero shows a collection's portrait image when it has one. Add this collection metafield in your Shopify admin and pick a 9:16 image at least 1500 pixels wide:

```text
Name:        Portrait image
Namespace:   custom
Key:         portrait_image
Type:        File, images only
Storefront:  Read access
```

### Site URL

On Vercel, canonical, `hreflang` and sitemap URLs use your production domain. Elsewhere, or for another domain, set `NUXT_PUBLIC_SITE_URL` at build time.

### Shopping assistant

The assistant needs [WebMCP](https://webmachinelearning.github.io/webmcp/), which only Chrome and Edge support for now. Enable `chrome://flags/#enable-webmcp-testing` to try it in Chrome, and register your domain for the origin trial of [Chrome](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241) and [Edge](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/) to replace the tokens in `app.head` of `nuxt.config.ts`.

It acts through the page's tools, which come from three places:

| Source | Tools |
| --- | --- |
| The store, over Medusa's Store API | `search_catalog`, `get_product`, `show_variant`, `browse_store`, `get_page`, `get_cart`, `update_cart`, `proceed_to_checkout` |
| The app, with `useAgentTool` or `@tool` | `list_discounts`, `set_market`, `filter_products`, `select_options`, `add_to_cart`, `apply_discount`, `save_note`, `new_address`, `edit_address`, `save_address`, `edit_profile`, `save_profile` |
| Nuxt | `navigate`, `list_targets` |

The store's tools, `list_discounts`, `set_market` and `navigate` are on every page but checkout's, the app's other tools only on the pages whose components register them. Checkout pages offer no tool: `proceed_to_checkout` opens checkout, where the shopper pays themselves.

The assistant is off until you set `AI_GATEWAY_API_KEY`, the key of the [Vercel AI Gateway](https://vercel.com/ai-gateway) its model runs through, which works from any host. Without it, the page shows no button and `/api/assistant` answers 404. The key stays on the server: the browser only learns whether the assistant is on. `NUXT_ASSISTANT_MODEL` picks the model, `anthropic/claude-haiku-5.5` by default.

`/api/assistant` accepts 30 requests per visitor every 10 minutes, then answers 429 with a `Retry-After` header. A reply sends one request per tool call, so a question takes about 3 to 5. Change the limit with `NUXT_ASSISTANT_RATE_LIMIT` and `NUXT_ASSISTANT_RATE_LIMIT_WINDOW` (in seconds). An invalid value falls back to its default, with a warning when the server starts. Visitors are told apart by their IP address, IPv6 addresses by their /64. Behind reverse proxies, set `NUXT_ASSISTANT_PROXY_HOPS` to their number so the visitor's address is read from `X-Forwarded-For`; otherwise every visitor shares one limit. The counts are kept in the server's memory for the 10,000 latest visitors, in the `assistant` storage mount of `nuxt.config.ts`. When several instances serve the store, mount a shared driver like Redis there: the limit then holds across instances but is approximate, since simultaneous requests can each read the count before the others write it. This built-in limit keeps one visitor from running up the bill; for a strict cap in production, add a rate limit on `/api/assistant` at your reverse proxy or gateway.

### Caching

The homepage and the catalog pages are cached on the CDN for an hour, and so are the Storefront API responses they read. Once that hour is over, a visit still gets the cached copy while it refreshes in the background, for up to a day. So a change in Shopify shows up within about two hours on a page with traffic, and later on a page that rarely gets visits. See `routeRules` in `nuxt.config.ts` and `server/plugins/cache.ts`.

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

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Renovate integration

Install [Renovate GitHub app](https://github.com/apps/renovate/installations/select_target) on your repository and you are good to go.
