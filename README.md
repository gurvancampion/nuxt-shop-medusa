# Nuxt Shop Template for Medusa

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

A storefront for a self-hosted [Medusa](https://medusajs.com) v2 backend, built with [Nuxt](https://nuxt.com) and [Nuxt UI](https://ui.nuxt.com): products, collections, search with filters, cart, checkout with card and wallet payment, customer accounts, a blog, markets in several currencies and languages, SEO, markdown for agents and a shopping assistant. It talks to Medusa through the Store API only: no custom API route, module or admin key.

It is a port of the [Nuxt UI shop template](https://github.com/nuxt-ui-templates/shop) from Shopify to Medusa, with the same components, look and URLs. The supported backend version is **Medusa v2.23.2**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://ui.nuxt.com/assets/templates/nuxt/shop-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="https://ui.nuxt.com/assets/templates/nuxt/shop-light.png">
  <img alt="The storefront's home page" src="https://ui.nuxt.com/assets/templates/nuxt/shop-light.png">
</picture>

## Features

- **Catalog** with departments and types, collections, a product page with variants, sale prices and stock, and quick add from product cards
- **Search with filters** on Medusa's Search Module: counts per value, price range, on sale, sort and pagination, also without JavaScript
- **Cart** with discount codes, automatic promotions, an order note and `/discount/<code>` links
- **Checkout** with addresses, shipping options, Stripe's card form, wallet buttons on the product page and at checkout, and a test payment for the demo
- **Customer accounts** with sign-in, registration, password reset, profile, addresses and order history, rendered signed in on the server
- **Markets and languages** from your Medusa regions, countries and store locales, with translated product text
- **Content** (blog, pages, policies and menus) as markdown and data files in the repository
- **SEO** with canonical URLs, `hreflang`, JSON-LD and a sitemap for every market
- **Markdown for agents**: every catalog and content page as markdown, with `llms.txt` and an OpenAPI document
- **WebMCP tools** for agents in the browser, and a **shopping assistant** that uses them, off until you set a model key
- **Cookie consent** banner, with a composable to load analytics only after consent
- **Runs anywhere Node runs**, behind any CDN

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose, Node.js 22.22.3, 24.15 or 26 and later (`.node-version` pins the one CI uses) and [pnpm](https://pnpm.io/installation) (the version is in `packageManager` of `package.json`).

```bash
git clone https://github.com/gurvancampion/nuxt-shop-medusa.git
cd nuxt-shop-medusa
docker compose up -d --wait   # a seeded Medusa on http://localhost:9000
pnpm install
pnpm dev                      # the storefront on http://localhost:3000
```

There is nothing to configure: once seeded, the demo backend writes its URL and publishable key to `api/.demo/storefront.env`, and the storefront reads that file when no backend variable is set. The first start migrates and seeds the database, which takes a few minutes; later starts reuse the data.

| What | Where |
|---|---|
| Storefront | http://localhost:3000 |
| Medusa admin | http://localhost:9000/app, `admin@example.com` / `supersecret` |
| Demo customer | `robin@example.com` / `supersecret`, with an address and a past order |
| Discount code | `WELCOME10`, 10% off; accessories also get 15% off automatically |
| Payment | "Test payment" (Medusa's manual provider): the order is placed and nothing is charged |

The demo has three regions (United States in USD, Europe in EUR, United Kingdom in GBP), English and French text, 15 products and two blogs. [`api/README.md`](api/README.md) documents the demo backend: what it seeds, its ports, password reset links (the demo logs them instead of sending emails), Stripe, and how to start again from an empty database. The demo is for local use only: never deploy `compose.yaml` as is or run its seed against a production database.

To try a production build instead of `pnpm dev`:

```bash
pnpm build
node --env-file-if-exists=.env .output/server/index.mjs
```

The built server doesn't read `.env` by itself (only `pnpm dev` and `pnpm build` do): `--env-file-if-exists` passes it the runtime variables, like Stripe's publishable key below.

### Try card and wallet payment

With a [Stripe](https://stripe.com) account in test mode, put its secret key in `api/.env` and its publishable key in `.env` (both ignored by git):

```dotenv
# api/.env
STRIPE_API_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...   # printed by `stripe listen`, see api/README.md

# .env
NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

Then recreate the backend (`docker compose up -d --force-recreate medusa`), forward Stripe's webhooks with the [Stripe CLI](https://docs.stripe.com/stripe-cli) as [`api/README.md`](api/README.md#stripe) shows, and restart the storefront (`pnpm dev`, or the production server with `.env` as above). Checkout then offers Stripe's card form next to the test payment, and [Link](https://docs.stripe.com/payments/link) shows as a wallet button on product pages (after accepting cookies) and at the start of checkout, with the code `000000` in test mode. Stripe's [test cards](https://docs.stripe.com/testing) include ones that ask for authentication or are declined.

## Connect your own Medusa

Set the backend's URL and its publishable key, in `.env` locally and in the environment where you build and run:

```dotenv
NUXT_PUBLIC_MEDUSA_BACKEND_URL="https://api.example.com"
NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY="pk_..."
# Optional: the URL the storefront's server reaches Medusa on, like an internal address
NUXT_MEDUSA_BACKEND_URL="http://medusa:9000"
```

Both are needed **when the storefront is built**, not only when it runs: the build reads the backend's regions and locales to create the markets (see [Markets and languages](#markets-and-languages)). With a backend URL that can't be reached, a production build fails with a message saying so; with no backend URL at all, it builds a single `en-us` market, which is how CI builds. Setting either variable, even to an empty value, stops the storefront from reading the demo's `api/.demo/storefront.env`. `.env.example` lists every variable.

### Backend prerequisites

The storefront only uses Medusa's Store API and auth routes. Your backend needs:

- **A publishable key linked to exactly one sales channel**, which has your products and a stock location. Medusa can only count stock for a single sales channel, and the storefront reads every variant's stock.
- **Regions** with their countries, currency, payment providers and shipping options. Every country of every region becomes a market.
- **Store locales** (admin: Settings, Store) for the languages you sell in, with product, variant, option, category and collection text translated in Settings, Translations. A store with no locale is in English.
- **The product search index.** Listings, filters, search and the category counts of the menus all go through `POST /store/search`, which exposes nothing until the backend declares an index and opens the route to it. Copy `api/src/search/product.ts`, `api/src/lib/search-index.ts` and `api/src/api/middlewares.ts` from the demo backend, list your currencies and locales in `search-index.ts`, and fill the index (admin: Settings, Search, or `pnpm medusa exec ./src/scripts/fill-search-indexes.ts` from the demo's scripts). An empty index answers like a store with no products, so every type disappears from the menus. [`api/README.md`](api/README.md#product-search-index) has the field contract and how to query it.
- **CORS**: the storefront's origin in Medusa's `STORE_CORS` and `AUTH_CORS`, since the browser calls the Store API and the auth routes itself.
- **Payment**: Medusa's manual provider (`pp_system_default`), shown as a test payment, and/or the Stripe provider (`pp_stripe_stripe`), see [Checkout and payment](#checkout-and-payment). The storefront only offers these two: another provider enabled in a region is not shown.
- **Password reset emails**: Medusa emits `auth.password_reset` and sends nothing itself. Add a subscriber that emails the link `<storefront origin><market prefix>/account/reset#token=<token>` through a notification provider, as the demo's `api/src/subscribers/password-reset-link.ts` builds it (the storefront passes the market prefix, like `/fr-fr`, in the request's `metadata.market`).

A few conventions the storefront follows:

- **Departments and types.** Departments are the categories the main menu links to, like Men; types are all the other categories, like Tops, minus `collection.hidden` in `app/app.config.ts`. A product is in one department and one or more types, and `/collections/<department>/<type>` lists the products in both. They are plain categories, not parent and child, because Medusa wants a category handle to be unique in the whole store.
- **Collections and categories share `/collections/<handle>`**, a collection first. Don't give a collection and a category the same handle.
- **Featured row.** The home page's product row shows the collection whose handle is `collection.featured` in `app/app.config.ts` (`featured`), or the newest products when there is none.
- **Sale prices** come from Medusa price lists of type `sale`: a variant whose calculated price is lower than its original price shows both.
- **Images.** A collection or category sets its home page images in two metadata keys, `image` (landscape) and `portrait_image` (shown instead on portrait screens); without them, the thumbnail of its newest product is used. The images go through Nuxt Image's resizer, which allows the backend's host; add another host, like a bucket or CDN of Medusa's file provider, to `NUXT_IMAGE_DOMAINS` at build time.
- **Colour swatches** come from `store.swatches` in `app/app.config.ts`, a colour per value name in every language: Medusa option values carry no colour.
- **Tax.** Amounts show as the store enters its prices: prices without tax get a Tax row, prices with tax show "Including X in taxes" under the total. The demo has neither tax rates nor tax-inclusive prices; to see both, add a tax region with a rate (admin: Settings, Tax Regions) and turn on tax-inclusive pricing for a region (Settings, Regions).
- **Calculated shipping prices** need a fulfillment provider that can calculate them; the demo's can't, so only flat-rate options were tried against a real backend.

### Markets and languages

Each country of each region becomes a market for each store locale that has a file in `i18n/locales`, like `/fr-fr` for French in France, with the region's currency and the locale's translated text. The interface is translated in English, French, German, Spanish and Italian; for another language, add its file (`nl.json`, with the same keys) and its store locale. The default market has no URL prefix: it is the first country of the first region, in English, unless `markets.defaultMarket` in `nuxt.config.ts` sets one, like `'en-gb'`. `store.locales` in `app/app.config.ts` picks a store locale when one language has several, like `{ fr: 'fr-CA' }`.

**Markets are read when the storefront is built.** Adding or changing a region, a country, a currency or a store locale in Medusa needs a new build, and a new currency or locale needs its fields in the search index first. Products, prices, stock, promotions and translations need no rebuild.

### Content

Blogs, articles, pages and policies are markdown files in `content/<language>/`, read with [Nuxt Content](https://content.nuxt.com) when the storefront is built:

```text
content/
  menus.yml                       # header and footer menus, with a label per language
  en/blogs/journal.md             # a blog, at /blogs/journal
  en/blogs/journal/<article>.md   # its articles, at /blogs/journal/<article>
  en/pages/about.md               # a page, at /pages/about
  en/policies/refund-policy.md    # a policy, at /policies/refund-policy
  fr/...                          # translations, same file names
```

The default market's language must have every file; a market whose language lacks one shows the default language's. The front matter of each kind is in `shared/content.ts` and is checked at build time, as is `menus.yml` (its comments explain its shape and how a menu item's path picks its mega menu panel). Everything in `content/` is public: Nuxt Content serves it through routes of its own. Changing content needs a rebuild.

## Customer accounts

Customers sign in with Medusa's email and password provider. Account pages render signed in on the server and send a visitor who isn't to sign-in and back; when a session expires, the storefront clears it and asks the shopper to sign in again. At sign-in or registration, the cart the visitor filled becomes theirs.

**The session cookie.** The customer's Medusa token is kept in a first-party cookie, `customer_token` (`SameSite=Lax`, `Secure` over HTTPS, expiring with the token, a day by default in Medusa). It is not `HttpOnly`: the browser calls Medusa itself and the JS SDK reads the token from it. A script injected into the storefront could therefore read the token; keep third-party scripts to what you trust, and set a content security policy.

Medusa's Store API also lets a signed-in customer change their own `metadata`, `phone` and `company_name`, although the storefront only edits first and last names.

## Checkout and payment

Checkout is part of the storefront: contact and shipping address (limited to the region's countries), billing address, shipping option, payment, then a confirmation page. Guests check out with an email; signed-in customers get their email and saved addresses. Checkout needs JavaScript, has no market switch (the URL's market applies), and offers no agent tool: the shopper always pays themselves.

The confirmation page opens for anyone who has its URL, as Medusa's order route does; it is `noindex`, never cached, and sends no `Referer`.

### Stripe

The storefront offers Stripe when `NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is set (read at runtime) and the cart's region has the Stripe provider. On the backend, configure `@medusajs/medusa/payment-stripe` with its id `stripe`, as `api/medusa-config.ts` does:

- **Capture.** `NUXT_PUBLIC_STRIPE_CAPTURE_METHOD` must match the provider's `capture` option: `automatic` (the default) for `capture: true`, `manual` for `capture: false`. The wallet buttons are created before any payment exists and need it up front; Stripe refuses their payment when it doesn't match. Most redirect payment methods need immediate capture, which the demo uses.
- **`automaticPaymentMethods: true`**, so the card form offers the methods enabled in your Stripe dashboard.
- **Webhooks.** Add an endpoint for `<backend>/hooks/payment/stripe_stripe` in the Stripe dashboard, with the events listed in [`api/README.md`](api/README.md#stripe), and set its signing secret as `webhookSecret`. Card payments work without it, but a shopper who pays and closes the tab before the storefront places the order then leaves a paid cart and no order. **Once wallets are on, webhooks are a prerequisite, not an option**: a wallet payment from the product page whose tab closes before the order is placed is only completed by the webhook, and only the webhook lets Medusa refund a paid order that fails (below).
- **The API version** is pinned in `api/medusa-config.ts` to the one the provider's bundled Stripe SDK targets; check it when upgrading Medusa.

**When the payment goes through but the order fails** (the last item sold out meanwhile, the cart changed during completion), the money is already captured:

- **With webhooks**, Medusa refunds the payment in full a few seconds later, and the storefront tells the shopper their payment was refunded. Medusa then logs two errors from its own workflow and Stripe provider ("Encountered an error when trying to recreate a payment session …" and "Error was thrown trying to refund payment") although the refund went through. The cart is left without a payment session, so the shopper starts a new cart.
- **Without webhooks, nothing refunds it.** The storefront tells the shopper the payment was received, not to pay again, and to contact the store. Placing the order again on the same cart uses that payment once the cause is gone; otherwise the store refunds it from the Stripe dashboard.

Either way, the storefront remembers a paid cart in the browser (`localStorage`) and, once that state has been shown, in the cart's metadata, so no browser offers to pay it again. See [`api/README.md`](api/README.md#stripe) for what happens on the backend.

### Wallets

Stripe's Express Checkout Element shows wallet buttons (Apple Pay, Google Pay, Link) in two places: in the product page's buy panel, where a press pays for the chosen variant and quantity in a cart of its own and leaves the visitor's cart untouched, and at the start of checkout, where it pays the visitor's cart. The sheet shows the region's countries, the store's shipping options for the address and the cart's total. Nothing shows when there is no Stripe publishable key, when the region lacks the Stripe provider, when Stripe reports no wallet for the browser, or for a variant that is sold out or has no price.

- **Apple Pay and Google Pay need HTTPS** and a domain registered in the Stripe dashboard as a payment method domain, in test mode too, so they don't show on `localhost`. Link shows on `http://localhost` in test mode.
- **Only Link was tried.** Apple Pay and Google Pay were never exercised on a device; [#30](https://github.com/gurvancampion/nuxt-shop-medusa/issues/30) tracks that check. Neither was a wallet that redirects, 3-D Secure inside a wallet, nor a payment that stays processing.
- **Stripe's script and consent.** Stripe.js loads on checkout's payment step and wallet area without asking for consent, since paying needs it. On product pages it only loads once the visitor has accepted cookies: visitors who haven't see no wallet there, and still have them at checkout. After consent, the element costs about 3.6 MB from Stripe's domains on each product page, loaded once the page is idle. No other page loads it.

## Shopping assistant and agent tools

### WebMCP tools

The storefront registers [WebMCP](https://webmachinelearning.github.io/webmcp/) tools, so an agent in the browser can act for the visitor on the page they see. Chrome and Edge support WebMCP behind a flag (`chrome://flags/#enable-webmcp-testing`) or through an origin trial: register your domain for the trial of [Chrome](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241) or [Edge](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/), then add each token to `nuxt.config.ts`:

```ts
app: {
  head: {
    meta: [{ 'http-equiv': 'origin-trial', content: '<your token>' }]
  }
}
```

| Where | Tools |
|---|---|
| Every page but checkout | `search_catalog`, `get_product`, `show_variant`, `browse_store`, `get_page`, `get_cart`, `update_cart`, `proceed_to_checkout`, `navigate`, `set_market`, `list_discounts` |
| Listings and search | `filter_products` |
| Product page | `select_options`, `add_to_cart` |
| Cart page, once the cart holds an item | `apply_discount`, `save_note` |
| Cart drawer, while open with an item | `apply_discount` |
| Account | `edit_profile`, `save_profile` on the profile; `new_address`, `edit_address`, `save_address` and Nuxt's `list_targets` on the addresses |
| Checkout | None |

`proceed_to_checkout` only opens checkout, which registers no tool, so no tool can pay or place an order. `update_cart` sets the quantity of each item (adding a second one means passing the new total), and `get_page` is how an agent reads a policy or a page, since `navigate` can't read text. Every call shows on the page with a way to stop it. The tools live in `app/components/app/StoreTools.ts` (definitions) and `app/utils/store-tools.ts` (code, loaded on the first call), and the components that offer the others; `llms.txt` describes them to agents too.

### Shopping assistant

A chat panel that searches the store and fills the cart through the page's tools, in browsers with WebMCP. It is **off until you set `AI_GATEWAY_API_KEY`**, the key of the [Vercel AI Gateway](https://vercel.com/ai-gateway) its model runs through, which works from any host. Without it, the page shows no button and `/api/assistant` answers 404; the key stays on the server, the browser only learns whether the assistant is on. `NUXT_ASSISTANT_MODEL` picks the model, `anthropic/claude-haiku-5.5` by default.

> [!NOTE]
> A conversation with a model has not been tried yet: the assistant was built and checked without a model key. Its panel, its labels in each language, its off state, its rate limit and the request it sends with the tool definitions were checked; whether a model then finds products and fills the cart was not.

`/api/assistant` accepts 30 requests per visitor every 10 minutes, then answers 429 with a `Retry-After` header. A reply sends one request per tool call, so a question takes about 3 to 5. Change the limit with `NUXT_ASSISTANT_RATE_LIMIT` and `NUXT_ASSISTANT_RATE_LIMIT_WINDOW` (in seconds); an invalid value falls back to its default, with a warning when the server starts. Visitors are told apart by their IP address, IPv6 addresses by their /64. Behind reverse proxies, set `NUXT_ASSISTANT_PROXY_HOPS` to their number so the visitor's address is read from `X-Forwarded-For`; otherwise every visitor shares one limit. The counts are kept in the server's memory for the 10,000 latest visitors, in the `assistant` storage mount of `nuxt.config.ts`; with several instances, mount a shared driver like Redis there (the limit is then approximate under simultaneous requests). For a strict cap in production, also rate-limit `/api/assistant` at your reverse proxy.

## SEO and markdown for agents

Pages carry canonical and `hreflang` URLs per market, JSON-LD and link-preview tags; the sitemap and `robots.txt` cover every market. Every catalog and content page has a markdown version at its URL plus `.md`, or with `Accept: text/markdown`, listed in `/llms.txt` and rendered whole in `/llms-full.txt`; `/openapi.json` describes them.

Set **`NUXT_PUBLIC_SITE_URL`** to the storefront's public URL at build time: canonical, `hreflang`, sitemap and `robots.txt` URLs use it, and without it `llms.txt` and `llms-full.txt` answer 404.

## Consent and analytics

A banner asks visitors to accept or refuse non-essential cookies and stores the choice for six months in a first-party `consent` cookie; the footer's Cookie Preferences link opens it again. The template ships no analytics. To add some, load them from a client plugin once `useConsent().choice` is `accepted` (`app/composables/consent.ts` has an example).

## Caching

The home page, catalog and content pages, their markdown versions, `llms.txt`, `llms-full.txt` and `openapi.json` are the same for every visitor: the server renders them without cookies, and the browser loads the cart and the session once the page has hydrated. They are sent with `Cache-Control: public, max-age=120, s-maxage=120` and `CDN-Cache-Control: public, max-age=3600, stale-while-revalidate=86400`, so a CDN that reads `CDN-Cache-Control` keeps them for an hour and refreshes them in the background for up to a day: a change in Medusa shows within about an hour on a page with traffic. Account, cart, search, checkout and discount-link responses send `Cache-Control: no-store`. See `routeRules` in `nuxt.config.ts` and `server/plugins/cache.ts`.

The server itself caches two things in its memory for an hour: the sitemap's walk of the catalog and `llms-full.txt`. With several instances, each keeps its own copy unless you configure a shared Nitro storage.

## Deployment

The storefront is a [Nitro](https://nitro.build) Node server:

```bash
pnpm build                       # with the backend variables and NUXT_PUBLIC_SITE_URL set
node .output/server/index.mjs    # PORT and HOST choose where it listens, 3000 by default
```

The server reads its runtime variables from the environment, not from `.env`. `.output` is self-contained: copy it to a server or a container image with Node.js and run it. Any host that runs Node works; Nuxt's [deployment documentation](https://nuxt.com/docs/getting-started/deployment) covers others.

| Variable | Read at | |
|---|---|---|
| `NUXT_PUBLIC_MEDUSA_BACKEND_URL`, `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` | Build and runtime | Required. The markets come from the build's backend |
| `NUXT_MEDUSA_BACKEND_URL` | Build and runtime | The server's own URL for Medusa, when it differs |
| `NUXT_PUBLIC_SITE_URL` | Build | Canonical, `hreflang`, sitemap and `llms.txt` URLs |
| `NUXT_IMAGE_DOMAINS` | Build | Other image hosts for the resizer |
| `IPX_HTTP_BLOCK_PRIVATE_IPS` | Runtime | `true` makes the resizer refuse private addresses, when every image host is public |
| `NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `NUXT_PUBLIC_STRIPE_CAPTURE_METHOD` | Runtime | Stripe |
| `AI_GATEWAY_API_KEY`, `NUXT_ASSISTANT_*` | Runtime | The assistant |

In production, also:

- Serve it over HTTPS: the session cookie is then `Secure`, and wallets need it.
- Rate-limit `/discount/` and `/api/assistant` at your proxy. A `/discount/<code>` link creates a Medusa cart for a visitor who has none, even for a code that doesn't exist.
- Put a CDN in front for the cached pages, see [Caching](#caching).

## Development

```bash
pnpm dev         # development server, with the demo backend or your own
pnpm lint
pnpm typecheck
pnpm build
```

CI runs lint, typecheck and a production build with no backend and no secret: the build then has a single `en-us` market and no catalog. The template has no test suite; changes are checked in a browser against the demo backend.

## Known limits

What a store owner or integrator should know before going live, by area.

**Markets and build**

- Markets, currencies and languages change only with a rebuild (see [Markets and languages](#markets-and-languages)).
- Without a backend at build time, the single fallback market is `en-us` whatever `markets.defaultMarket` says, and the content check wants every file in that market's language, English. A store whose default language isn't English, with content only in that language, must give CI a backend URL to build.

**Catalog and search**

- **Price filter and price sort** use the index's prices: the lowest price per currency, sale price lists included, without a region's own price rules, taxes or customer groups. A card shows the calculated price, so in a region with price rules or tax-inclusive prices the two can differ slightly. Products without a price in the market's currency come last in either direction.
- A price list that starts or ends on a date changes no index record: the index keeps the old price and sale flag until the product changes or the index is rebuilt.
- Catalog pages show the market's public prices: a customer group's prices show only once the item is in that customer's cart.
- **Search** with Medusa's PostgreSQL provider: every word must match, and only the last also as the start of a word; English stemming and accent folding apply to every language (no French stemming, and English stopwords alone find nothing); only titles and descriptions are searched, in the source and translated text, not categories, tags or materials. A store that needs more configures another search provider on the backend.
- Filters: at most 19 filter groups apply at once, a value is cut at 100 characters and a group at 20 values; a filter lists the 100 most common values of its field (`store.filters.facets` in `app/app.config.ts`); an option title containing a colon is split at the first colon. On a market switch, option filters are dropped when the language changes and the price range when the currency changes.
- The chosen variant is in the URL as option names and values in the market's language (`?Size=M`, `?Taille=M`): a link shared in one language opens the default variant in another, and editing an option's translation changes its links. On a product whose variants don't cover every combination, some variants can't be reached by clicking from another one.
- A variant on backorder is announced as in stock in JSON-LD and link previews.
- Product descriptions are rendered as markdown, with raw HTML and unsafe link schemes removed.
- A reload on a product page shows its default breadcrumb (department, then type) rather than the listing the shopper came from, and a page number past the last page answers 404.
- Product cards hydrate when they scroll into view: a tap on quick add in the instant before does nothing and has to be repeated.

**Cart and discounts**

- The cart id is kept for 30 days in a `cart_id` cookie the browser can read. Whoever holds a cart id can read and change that cart, as with any Medusa Store API client.
- Cart changes, like checkout, need JavaScript.
- Medusa promotion codes are case-sensitive: the storefront tries a code as typed, then in upper case.
- An unusable code gets one message whatever the reason (unknown, expired, used up, not for this cart): the Store API doesn't tell them apart.
- A `/discount/<code>` code that can't apply yet (an empty cart, or nothing it takes off) waits in a `discount_code` cookie for 7 days and is tried again when the cart changes. `?redirect=` only accepts a path of the storefront.
- The cart note is stored in the cart's `metadata.note` and shows on the order in the Medusa admin, not on the confirmation or account order pages: Medusa's order route returns no metadata.
- Stock, missing-price and completed-cart errors are recognised by the text of Medusa's messages; an upgrade that rewords them falls back to the generic message.
- On a market change, the cart moves to the new region; a line with no price there is removed, with a notice.

**Accounts and shared browsers**

- Signing out forgets the cart in that browser. It stays in Medusa, owned by the customer, but signing in again starts from an empty cart.
- A guest's cart left in a browser, with the email and address typed at checkout, goes to the next customer who signs in there, who sees the address as well as the items: the storefront can't tell that guest from a customer who filled the cart before signing in.
- A cart left by a session that expired without a sign-out shows its items, and on checkout its email and address, to the next visitor of that browser until someone signs in or out, as a guest's cart does for its 30 days.
- Medusa v2.23.2 transfers a cart to any customer who asks, even one that belongs to another registered customer. The storefront checks ownership itself before a transfer, a payment or an order; another client of the same backend isn't held to that.
- A guest order placed with an account's email isn't attached to that account, and checkout can't save a new address to the account (the Addresses page does).

**Checkout and payment**

- Only the manual provider and Stripe are implemented.
- Not verified: a currency without two decimals end to end (the demo has none), a payment method that stays processing such as a bank debit, manual capture on the backend, and calculated shipping prices against a real provider.
- The return address of a redirect payment keeps the cart id in the address bar and history. Removing the Stripe keys while carts hold Stripe sessions leaves those carts unable to pay another way.
- The paid state is marked on the cart only once the storefront has shown it: a shopper who closes the tab before leaves no mark there, and anyone with the cart id can set or clear it, like anything else on the cart.
- The storefront looks for the webhook's refund for 24 seconds after telling the shopper their order wasn't placed; a later refund shows on their next visit.
- Wallets: a signed-in customer's wallet order takes the wallet's email; the sheet shows shipping rates before tax while its total includes tax; a discount link's code isn't carried to the product page's wallet cart (automatic promotions apply); a shipping method the wallet set at checkout stays after a cancel, because the Store API can't remove one.
- Each cancelled wallet press on a product page leaves a cart in Medusa with the variant and the wallet's partial address (country, state, city, postal code); one that failed after Pay also holds the email, full addresses and phone. Nothing in the storefront removes them.

**Agents and the assistant**

- A conversation with a model was never run (see [Shopping assistant](#shopping-assistant)).
- Tool results and messages are in English whatever the market; store text comes in the market's language. Lists are capped and say when there is more, and `get_page` returns up to 8,000 characters.
- An agent's Stop control can't be reached while a modal the visitor opened is in front, and can't take back a request already sent.
- `llms-full.txt` makes about one Store API request per product and listing, once an hour per server process; a catalog that takes over 60 seconds to render gets an error. The sitemap's catalog walk gives up after 30 seconds, and `robots.txt` repeats every rule per market (about 99 KB with 16 markets).
- The sentences around the data in markdown pages are in English in every market.

## Credits

Based on the [Nuxt UI shop template](https://github.com/nuxt-ui-templates/shop), which started in [nuxt-modules/shopify](https://github.com/nuxt-modules/shopify) by [@freb97](https://github.com/freb97). The demo backend's seed is based on the seed of Medusa's starter, see [`api/THIRD_PARTY_NOTICES.md`](api/THIRD_PARTY_NOTICES.md); the demo images are CC0, see `api/seed/images/CREDITS.md` and `public/images/content/CREDITS.md`.

Published under the [MIT License](LICENSE).
