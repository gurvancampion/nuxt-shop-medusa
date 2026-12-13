# Demo backend

A stock [Medusa](https://medusajs.com) v2.23.2 application with a seeded demo catalog, for trying the storefront locally without any account. It has no custom API route and no custom module.

> [!WARNING]
> The demo seed is for local demos only. Never run it, or this application's migrations, against a production database, and never reuse the demo secrets and credentials below.

## Start

From the repository root, with Docker:

```bash
docker compose up -d --wait
```

This starts PostgreSQL, Redis and Medusa. The first start migrates the database and seeds the demo data, then the stack reports healthy. Later starts reuse the data and seed nothing.

| What | Where |
|---|---|
| Store API | http://localhost:9000/store |
| Admin | http://localhost:9000/app |
| Admin email | `admin@example.com` |
| Admin password | `supersecret` |

To start again from an empty database, delete the volumes, which also deletes the uploaded images:

```bash
docker compose down -v
```

### Ports and origins

| Variable | Default | Use |
|---|---|---|
| `MEDUSA_PORT` | `9000` | Host port of Medusa. Image URLs are built from it at seed time, so change it before the first start or reset the volumes. |
| `STOREFRONT_URL` | `http://localhost:3000` | Origin of the storefront, allowed by the store and auth CORS settings |

Set them in the shell or in a `.env` file next to `compose.yaml`, for example to run several checkouts side by side. PostgreSQL and Redis are not published on the host; use `docker compose exec postgres psql -U medusa` to reach the database.

## Publishable key for the storefront

Once seeding is done, and on every start, Medusa writes `api/.demo/storefront.env` (ignored by git):

```dotenv
MEDUSA_BACKEND_URL=http://localhost:9000
MEDUSA_PUBLISHABLE_KEY=pk_...
```

The key is linked to the demo's sales channel. The file is written before the stack reports healthy, so it exists once `docker compose up --wait` returns.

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
| Translations | French (`fr-FR`) text for products, variants, options, option values, categories, collections, tags, regions and shipping options |
| Admin user | See above |

Banner images are in the `image` (landscape) and `portrait_image` keys of a collection's or category's metadata.

Ask for French text with the `x-medusa-locale: fr-FR` header or the `locale=fr-FR` query parameter.

## How the seed works

The seed is the set of scripts in `src/migration-scripts`. `medusa db:migrate` runs every script there that has not run yet, once, in name order, after the database migrations, and records it in the `script_migrations` table. That is why a second start seeds nothing.

To add demo data, add a new script with a later name, like `seed-060-promotions.ts`. Do not edit a script that has already run: it will not run again on an existing database. The catalog itself is described in `src/lib/demo-catalog.ts`.

The images in `seed/images` are uploaded through Medusa's File Module (the local file provider), so Medusa serves them under `/static` like any image added in the admin. They are all CC0; `seed/images/CREDITS.md` lists the source and licence of each.

The store, region and catalog scripts are based on the seed of Medusa's starter, under the MIT licence: see `THIRD_PARTY_NOTICES.md`.

## Without Docker

You need Node.js 22.22 or later (`.node-version` pins the version the image uses), pnpm, PostgreSQL and Redis. In `api/`:

```bash
pnpm install
cp .env.example .env   # then adjust DATABASE_URL and REDIS_URL
pnpm medusa db:migrate  # migrates and seeds
pnpm dev
```

The Docker image runs the production build instead (`pnpm build`, then `medusa start` in `.medusa/server`). Medusa records each seed script under its file name, `.ts` from the sources and `.js` from the build, so use one way or the other against a given database, not both.
