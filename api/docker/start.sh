#!/bin/sh
# Starts the demo backend.
#
# 1. `db:migrate` runs the database migrations, then every script of
#    src/migration-scripts that has not run yet, in name order. On the first
#    start these scripts seed the demo data; afterwards there is nothing to run.
# 2. The publishable key is written for the storefront.
# 3. The server starts; the healthcheck passes once it answers.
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

medusa exec ./src/scripts/write-storefront-env.js
exec medusa start
