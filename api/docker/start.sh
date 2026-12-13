#!/bin/sh
# Starts the demo backend.
#
# 1. `db:migrate` runs the database migrations, then every script of
#    src/migration-scripts that has not run yet, in name order. On the first
#    start these scripts seed the demo data; afterwards there is nothing to run.
# 2. The publishable key is written for the storefront.
# 3. The server starts; the healthcheck passes once it answers.
set -eu

medusa db:migrate
medusa exec ./src/scripts/write-storefront-env.js
exec medusa start
