# Demo backend

A stock [Medusa](https://medusajs.com) v2.23.2 application with a seeded demo catalog, for trying the storefront locally without any account. It has no custom API route and no custom module: beyond the seed, it only adds the product search index the storefront reads through `POST /store/search`, and a subscriber that logs password reset links.

> [!WARNING]
> The demo seed is for local demos only. Never run it, or this application's migrations, against a production database, and never reuse the demo secrets and credentials below.
>
> Do not deploy `compose.yaml` as is either: it has a demo database password, a database connection without SSL (`sslmode=disable`), Redis without authentication, demo secrets and a demo admin password.

## Start

From the repository root, with Docker:

```bash
docker compose up -d --wait
```

This starts PostgreSQL, Redis and Medusa, which runs its production build. The first start migrates the database, seeds the demo data and fills the product search index, then the stack reports healthy. Later starts reuse the data, seed nothing and only check that the index is filled.

| What | Where |
|---|---|
| Store API | http://localhost:9000/store |
| Admin | http://localhost:9000/app |
| Admin email | `admin@example.com` |
| Admin password | `supersecret` |
| Demo customer email | `robin@example.com` |
| Demo customer password | `supersecret` |

To start again from an empty database, delete the volumes, which also deletes the uploaded images:

```bash
docker compose down -v
```

### If the first start fails

A seed that stops halfway cannot resume. Medusa then stays stopped instead of restarting, `docker compose up --wait` reports `container … exited (1)`, and the end of `docker compose logs medusa` says what failed. Delete the half-seeded data and start again:

```bash
docker compose down -v
docker compose up -d --wait
```

Starting again without `down -v` stops at once with the same advice, without creating or uploading anything.

If seeding went through and only filling the search index failed, the log says so instead and the data is intact: start again without `down -v`, and the index is filled from where it stopped.

### Ports and origins

| Variable | Default | Use |
|---|---|---|
| `MEDUSA_PORT` | `9000` | Host port of Medusa. Image URLs are built from it at seed time, so change it before the first start or reset the volumes. |
| `MEDUSA_BIND_ADDRESS` | `127.0.0.1` | Host address Medusa is published on. Only this machine can reach it by default; `0.0.0.0` opens it to your network, with the public demo credentials. |
| `STOREFRONT_URL` | `http://localhost:3000` | Origin of the storefront, allowed by the store and auth CORS settings, and of the password reset links the demo logs |

Set them in the shell or in a `.env` file next to `compose.yaml`, for example to run several checkouts side by side. PostgreSQL and Redis are not published on the host; use `docker compose exec postgres psql -U medusa` to reach the database.

## Publishable key for the storefront

Once seeding is done, and on every start, Medusa writes `api/.demo/storefront.env` (ignored by git):

```dotenv
MEDUSA_BACKEND_URL=http://localhost:9000
MEDUSA_PUBLISHABLE_KEY=pk_...
```

The key is linked to the demo's sales channel. The file is written before the stack reports healthy, so it exists once `docker compose up --wait` returns. Each start deletes it before migrating, so a key from an earlier stack never passes for the current one; `docker compose down -v` itself leaves the file in place until the next start. It belongs to the owner of `api/.demo`, not to root.

## Demo data

| Data | Content |
|---|---|
| Store | Currencies USD (default), EUR and GBP; store locales `en-US` and `fr-FR` |
| Regions | United States (USD), Europe (EUR: France, Germany, Spain, Italy, Netherlands, Belgium), United Kingdom (GBP), each with the manual payment provider and a Standard and an Express shipping option |
| Sales channel | `Storefront`, with its publishable key and the warehouse |
| Categories | Departments `men`, `women`, `unisex` and types `tops`, `bottoms`, `dresses`, `outerwear`, `shoes`, `accessories`. Every product is in one department and at least one type; departments have banner images |
| Collections | `featured`, `new-arrivals`, `essentials`, each with banner images |
| Products | 15 products with options (Size, Shoe size, Waist, Color), variants, variant images and tags. `XL / Grey` of the Everyday Hoodie is sold out, and the Canvas Backpack is sold out in every variant |
| Sale prices | The `Seasonal Sale` price list lowers the price of four products |
| Promotions | The code `WELCOME10`, 10% off the items of any cart, and the automatic promotion `ACCESSORIES15`, 15% off the items of the `accessories` category, which Medusa applies to every cart that holds one. Both are percentages, so they work in every currency. The demo customer's order holds no accessory, so it has neither |
| Translations | French (`fr-FR`) text for products, variants, options, option values, categories, collections, tags and shipping options. Regions stay in English: the Store API does not translate them |
| Admin user | See above |
| Demo customer | Robin Fairweather, see above, to sign in on the storefront. One saved address in Portland, Oregon, the default for shipping and billing, and one past order in USD: two Classic Tees and an Everyday Hoodie at its sale price, Standard Shipping, paid with the manual provider, then captured, fulfilled and shipped, so the storefront shows it as paid and shipped. The identity and address are made up |

Banner images are in the `image` (landscape) and `portrait_image` keys of a collection's or category's metadata.

Ask for French text with the `x-medusa-locale: fr-FR` header or the `locale=fr-FR` query parameter.

## Product search index

The storefront lists, filters and searches products through Medusa's Search Module, with `POST /store/search`. The index is declared in `src/search/product.ts`, and `src/api/middlewares.ts` opens the route to it and to no other index with `configureStoreSearch({ allowed_indexes: { product: true } })` (any other index name answers 404). Because the index declares `status` and `sales_channel_ids` as filterable, Medusa narrows every query to published products of the publishable key's sales channels.

To make another Medusa compatible, copy those two files and `src/lib/search-index.ts`. The field names, types and modifiers are what the storefront relies on, and the route answers 400 for a field the index does not declare or does not allow for that use. `<currency>` is a lower-case currency code like `eur`, `<locale>` a store locale in lower case with an underscore like `fr_fr`:

| Field | Declared as | Holds | Used for |
|---|---|---|---|
| `id` | `keyword().filterable().retrievable()` | The product id, the only field a hit returns | The hits |
| `status` | `keyword().filterable().retrievable(false)` | Status | Medusa's own scoping of the route |
| `sales_channel_ids` | `keyword().array().filterable().retrievable(false)` | Sales channel ids | Medusa's own scoping of the route |
| `title` | `text().searchable({ weight: 3 }).sortable()` | Source text | Free-text search, title sort |
| `description` | `text().searchable()` | Source text | Free-text search |
| `title_<locale>` | `text().searchable({ weight: 3 })` | Title in each store locale | Free-text search |
| `description_<locale>` | `text().searchable()` | Description in each store locale | Free-text search |
| `created_at` | `date().sortable()` | Creation date | Date sort |
| `category_ids`, `tag_ids` | `keyword().array().filterable().facetable()` | Category and tag ids | Page scope (department, type), filters |
| `collection_id` | `keyword().filterable()` | Collection id | Page scope |
| `option_values`, `option_values_<locale>` | `keyword().array().filterable().facetable()` | `<option title>:<value>` for each value the product offers, like `Size:M` or `Taille:M` | Option filters |
| `min_price_<currency>`, `max_price_<currency>` | `float().filterable().sortable().facetable({ types: ['stats'] })` | Lowest and highest variant price | Price range, price sort, price bounds |
| `on_sale_<currency>` | `boolean().filterable().facetable()` | Whether the cheapest variant costs less than its original price | On-sale filter |

Every field but `id` is also `retrievable(false)`. The price fields need `facetable({ types: ['stats'] })`: a bare `facetable()` on a number only allows range facets, so the price bounds query fails.

The currencies and locales are listed in `src/lib/search-index.ts` and match the demo store. A store that adds a region currency or a locale adds it there; the index is rebuilt on the next start, and each start logs a warning while a region currency or store locale is missing from it. Prices are per currency, sale price lists included, without a region's price rules or taxes. A product is on sale when a variant at its lowest price has a higher original price, which is the price a product card shows crossed out.

`db:migrate` creates the index and Medusa would fill it in the background once the server runs. The demo stack fills it before writing the publishable key instead (`src/scripts/fill-search-indexes.ts`), so the storefront never queries an empty index; a later start finds it filled and does nothing, and a fill that fails stops the start. From then on, the index follows changes as they happen: products, variants, options, tags, categories, translations, price lists, and deleted collections and sales channels. A price list that starts or ends on a date changes no record, so the index keeps the old price until the product changes again or the index is rebuilt (in the admin under Settings, Search).

Querying it:

- A hit is `{ id, document: { id } }`; the total is `metadata.count` (`null` with `count: "none"`).
- The `category_ids` facet counts every category of the matching products, departments and types together: on a department page it holds the department itself, on a type page the other types of multi-type products. Keep only the categories the filter offers.
- Option values of every option share one field, so a value facet's `limit` must cover all of them together (27 values in the demo). Without a `limit`, a value facet returns 10 values.
- Boolean facet values come back as the strings `"true"` and `"false"`.
- Free text searches every searchable field. Typo tolerance (`search_options.typo_tolerance: true`) and prefix matching of the last word (`search_options.match_strategy: "last"`) can be asked per query. The PostgreSQL provider uses one text search language (English) for every field, so French words are not stemmed as French; accents are ignored.
- Category, collection and tag names are not searchable; the storefront labels categories and tags from the Store API.

## Password reset links

The demo sends no email. When a shopper asks for a password reset on the storefront, `src/subscribers/password-reset-link.ts` logs the link instead, on Medusa's `auth.password_reset` event:

```bash
docker compose logs medusa | grep "Password reset link"
```

```text
Password reset link for ada@example.com (demo only, valid for 15 minutes): http://localhost:3000/account/reset#token=...
```

The link opens the storefront's reset screen, with the token in the URL fragment so it never reaches a server log. Its origin is `STOREFRONT_URL`; the storefront adds the shopper's market prefix, like `/fr-fr`, in the request's metadata. Medusa makes a token that works once, for 15 minutes, and emits nothing for an email that has no account. A real store replaces this subscriber with one that emails the link through a notification provider, and never logs it.

## Stripe

Stripe is off by default: the regions offer the manual payment provider only. To take test payments, put test-mode keys in `api/.env`, which git ignores:

```bash
STRIPE_API_KEY=sk_test_...         # the secret key, from the Stripe dashboard in test mode
STRIPE_WEBHOOK_SECRET=whsec_...    # the signing secret `stripe listen` prints, see below
```

`compose.yaml` passes `api/.env` to the backend's container when the file exists (`env_file`), every line of it, not only these two. The variables `compose.yaml` sets under `environment` win over the file's, so a `DATABASE_URL`, `REDIS_URL`, secrets, URLs or CORS origins copied from `.env.example` don't change the stack; anything else in the file reaches the container as it is. Only that file is read: keys exported in your shell are not passed to the container. Without Docker, Medusa reads the same `api/.env`.

Then recreate the backend (`docker compose up -d --force-recreate medusa`). With `STRIPE_API_KEY` set, `medusa-config.ts` loads Medusa's Stripe provider as `pp_stripe_stripe`, with immediate capture (`capture: true`) and the payment methods the Stripe account enables (`automaticPaymentMethods: true`). On every start, `src/scripts/enable-stripe.ts` adds it to each region that lacks it, beside the manual provider. The storefront shows the card form once it has the publishable key too, `NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in its own `.env`.

Stripe tells Medusa about a payment through a webhook, at `/hooks/payment/stripe_stripe`. Medusa completes the cart of a payment that succeeded about 5 seconds after the event, so a shopper who closed the tab right after paying still gets an order. Locally, the [Stripe CLI](https://docs.stripe.com/stripe-cli) forwards the events, and prints the signing secret for `STRIPE_WEBHOOK_SECRET`. It needs your account first: run `stripe login` once, or give it the secret key in its environment, like `STRIPE_API_KEY` from `api/.env` (`set -a; . ./api/.env; set +a` in the shell that runs it). Without either, it stops with "You have not configured API keys yet". Avoid `--api-key`, which puts the key in the process list:

```bash
stripe listen --forward-to localhost:9000/hooks/payment/stripe_stripe \
  --events payment_intent.succeeded,payment_intent.amount_capturable_updated,payment_intent.payment_failed,payment_intent.canceled,payment_intent.processing,payment_intent.requires_action,payment_intent.partially_funded
```

The provider sends Stripe API version `2026-11-18.endive` (`apiVersion` in `medusa-config.ts`), the version its bundled Stripe SDK (`stripe` 23.3.0) is generated for, rather than its own default, `2024-04-10`, about which Stripe logs "You are using an outdated API version" on every call. A card payment, a 3-D Secure one, a Bancontact redirect, a refused card and a payment completed by the webhook after the tab closed were checked with it. When upgrading `@medusajs/payment-stripe`, check the Stripe SDK it brings and those payments again before changing it.

Without webhooks, card payments still work: the storefront completes the cart itself, and a shopper who closed the tab finds the payment received when they come back to checkout, without paying again. A deployed store adds a webhook endpoint for these events in the Stripe dashboard instead, and needs one once the wallet buttons are on: a wallet payment from a product page whose tab closes before the order is placed is only completed by the webhook (see the root README's "Checkout and payment").

A payment can go through and its order still fail, like when the last item sold out meanwhile. What happens to the money depends on the webhook (Medusa v2.23.2, `compensatePaymentIfNeededStep`):

- With webhooks, Medusa gets the payment from the event, captures it, and completes the cart again. When that fails too, it refunds the payment in full, a few seconds after the shopper paid. The storefront reads the refund on the cart and tells the shopper. Medusa then tries to start a new payment session for the cart with the old one's data, which Stripe refuses ("You may only specify one of these parameters: allowed_payment_method_types, automatic_payment_methods"), and logs "Error was thrown trying to refund payment" even though the refund went through. The cart is left without a session.
- Without webhooks, nothing refunds the payment in the failures the storefront meets, like stock or the order's creation: Medusa's cart completion fails there before it records the payment, so it has nothing to revert. (Medusa v2.23.2 authorizes the payment at the very end of the completion, and tries to cancel or refund it when one of the few steps after that fails, like recording its transactions; that case wasn't produced here.) The money stays captured in Stripe with no order, and the storefront tells the shopper not to pay again and to contact the store. The cart keeps its session, so completing it again once the cause is gone, like the item back in stock, places the order with that payment. Otherwise the store refunds it from the Stripe dashboard.

Removing the keys turns the provider off on the next start; the regions keep it in their list, and the storefront no longer offers it. A cart that already has a Stripe payment session can't pay with the manual provider then: Medusa can't delete a session whose provider is gone, so that shopper needs a new cart. Removing Stripe from a region in the admin lasts only until the next start while the keys are set.

## How the seed works

The seed is the set of scripts in `src/migration-scripts`. `medusa db:migrate` runs every script there that has not run yet, once, in name order, after the database migrations, and records it in the `script_migrations` table. That is why a second start seeds nothing.

To add demo data, add a new script with a later name, like `seed-070-gift-cards.ts`. Do not edit a script that has already run: it will not run again on an existing database.

A database seeded before a script existed runs it on its next start. The promotions' script (`seed-060-promotions.ts`) creates only the codes that don't exist yet and leaves an existing one as it is, with a warning. The demo customer's script (`seed-100-demo-customer.ts`) leaves an existing account with its email as it is, with a warning, so it never touches data a shopper made by hand. It creates its order through Medusa's own workflows, as a checkout would: a cart, a shipping method, a payment session with the manual provider and the cart's completion, then the payment's capture, a fulfillment and its shipment.

A script that fails is run again on the next start, but the seed scripts only create data. The ones that create it in several steps check first whether an earlier attempt left some, and stop with a message asking for `docker compose down -v` instead of duplicating it. The catalog itself is described in `src/lib/demo-catalog.ts`.

The images in `seed/images` are uploaded through Medusa's File Module (the local file provider), so Medusa serves them under `/static` like any image added in the admin. They are all CC0; `seed/images/CREDITS.md` lists the source and licence of each.

The store, region and catalog scripts are based on the seed of Medusa's starter, under the MIT licence: see `THIRD_PARTY_NOTICES.md`.

## Without Docker

You need Node.js 22.22 or later (`.node-version` pins the version the image uses), pnpm, PostgreSQL and Redis. In `api/`:

```bash
pnpm install
cp .env.example .env   # then adjust DATABASE_URL and REDIS_URL
pnpm medusa db:migrate  # migrates and seeds
pnpm medusa exec ./src/scripts/fill-search-indexes.ts  # fills the product search index
pnpm medusa exec ./src/scripts/enable-stripe.ts  # adds Stripe to the regions, when STRIPE_API_KEY is set
pnpm medusa exec ./src/scripts/write-storefront-env.ts  # writes .demo/storefront.env
pnpm dev
```

The Docker image runs the production build instead (`pnpm build`, then `medusa start` in `.medusa/server`). Medusa records each seed script under its file name, `.ts` from the sources and `.js` from the build, so use one way or the other against a given database, not both.
