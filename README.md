# Nuxt Shop Template

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

Shopify storefront with products, collections, search with filters, cart, customer accounts, blogs, analytics and more. Built using [Nuxt UI](https://ui.nuxt.com) components on top of [Nuxt Shopify](https://shopify.nuxtjs.org) and the Hydrogen SDK.

- [Live demo](https://nuxt-shopify.vercel.app/)
- [Documentation](https://ui.nuxt.com/docs/getting-started/installation/nuxt)

> This template started in [nuxt-modules/shopify](https://github.com/nuxt-modules/shopify) by [@freb97](https://github.com/freb97).

## Features

- **Shopify's standard paths**: Products, collections, search with filters, cart, blogs, pages and policies at the paths Shopify links to, plus a sitemap, `robots.txt` and `/discount/<code>` links
- **Customer accounts**: Log in with the Customer Account API to view your profile, addresses and order history
- **Markets and i18n**: Languages and countries come from your store's markets, with page localizations through Nuxt i18n
- **Analytics and consent**: Shopify analytics and cookie consent through the Customer Privacy API
- **Image optimization**: Product images served through the Shopify provider of Nuxt Image
- **Typed GraphQL**: Storefront and Customer Account operations are typed by the module's codegen, with a GraphQL explorer in development

## Quick Start

```bash [Terminal]
npm create nuxt@latest -- -t ui/shop
```

## Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-name=shop&repository-url=https%3A%2F%2Fgithub.com%2Fnuxt-ui-templates%2Fshop&env=NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_SESSION_PASSWORD&envDescription=A%20random%20secret%20of%20at%20least%2032%20characters%20for%20the%20customer%20account%20session&demo-url=https%3A%2F%2Fnuxt-shopify.vercel.app%2F&demo-title=Nuxt%20Shop%20Template&demo-description=A%20Shopify%20storefront%20template%20with%20products%2C%20collections%2C%20cart%20and%20customer%20accounts.)

## Setup

Make sure to install the dependencies:

```bash
pnpm install
```

Out of the box, the template is connected to a demo store, so it runs without any configuration. To connect your own store, copy `.env.example` to `.env` and fill in your Shopify credentials:

```bash
NUXT_SHOPIFY_NAME="..."
NUXT_SHOPIFY_CLIENTS_STOREFRONT_API_VERSION="2026-10"
NUXT_SHOPIFY_CLIENTS_STOREFRONT_PUBLIC_ACCESS_TOKEN="..."
NUXT_SHOPIFY_STOREFRONT_ID="..."
NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_CLIENT_ID="..."
```

> [!NOTE]
> Product pages show low stock from each variant's `quantityAvailable`, so enable the `unauthenticated_read_product_inventory` Storefront API permission for your access token. Without it, every product query fails with `ACCESS_DENIED`.

The customer account is always enabled, so the client ID of your store's [Customer Account API](https://shopify.nuxtjs.org/essentials/customer-account) is required. The demo store's client only accepts the demo's domains, so sign-in on your own deployment needs your own client ID with your domain's callback URL registered in Shopify. In development, a session password is generated for you. In production, set `NUXT_SHOPIFY_CLIENTS_CUSTOMER_ACCOUNT_SESSION_PASSWORD` to a random secret of at least 32 characters.

The template builds its languages and countries from your store's markets. A language is only offered when `i18n/locales` has a translation file named after its lowercase Shopify language code (`en.json`, `de.json`, `es.json`, `fr.json` and `it.json` are included), so add one, like `nb.json`, for every other language your store sells in. Languages with a region (`PT_BR`, `PT_PT`, `ZH_CN` and `ZH_TW`) don't fit the template's `<language>-<country>` locale codes, so the build skips them with a warning.

Canonical, `hreflang`, sitemap and `robots.txt` URLs use your production URL on Vercel. Elsewhere, or to use another domain, set `NUXT_PUBLIC_SITE_URL` to the public URL of your storefront at build time.

Every product, collection, page, policy and article is also available as markdown for AI agents through [nuxt-agent-discovery](https://github.com/benjamincanac/nuxt-agent-discovery): append `.md` to a URL, send `Accept: text/markdown`, or start from `/llms.txt`. Prices follow the market of the URL, so `/de-de/products/hoodie.md` is in euros.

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
