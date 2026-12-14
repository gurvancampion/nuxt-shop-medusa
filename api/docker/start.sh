#!/bin/sh
# Starts the demo backend.
#
# 1. `db:migrate` runs the database migrations, creates the search indexes,
#    then runs every script of src/migration-scripts that has not run yet, in
#    name order. On the first start these scripts seed the demo data;
#    afterwards there is nothing to run.
# 2. The search indexes are filled if they need it, so the storefront never
#    gets a key to an empty index. Later starts only check.
# 3. With Stripe's keys in the environment, Stripe is added to every region
#    that doesn't have it yet, also on a database seeded before the keys.
# 4. The publishable key is written for the storefront.
# 5. The server starts; the healthcheck passes once it answers.
set -eu

# A key file left by an earlier stack would be stale until this one is seeded
rm -f "${STOREFRONT_ENV_FILE:-/app/.demo/storefront.env}"

if ! medusa db:migrate; then
  cat >&2 <<'MESSAGE'

  ====================================================================
  The demo backend could not migrate or seed its database (see above).
  A half-done seed cannot resume. Delete the demo data and start again:

      docker compose down -v
      docker compose up -d --wait
  ====================================================================

MESSAGE
  exit 1
fi

if ! medusa exec ./src/scripts/fill-search-indexes.js; then
  cat >&2 <<'MESSAGE'

  ====================================================================
  The demo backend could not fill its product search index (see above).
  The demo data is intact: start again to resume.

      docker compose up -d --wait
  ====================================================================

MESSAGE
  exit 1
fi

medusa exec ./src/scripts/enable-stripe.js
medusa exec ./src/scripts/write-storefront-env.js
exec medusa start
