# Spike #23: wallet payment against a Medusa cart (not for merge)

Throwaway code that tests the spec's "Express checkout" design against Medusa v2.23.2 and its Stripe provider. The findings are in the pull request.

| File | What it is |
|---|---|
| `../api/medusa-config.ts`, `../compose.yaml` | Stripe provider, on when `STRIPE_API_KEY` is set; `STRIPE_CAPTURE=false` for manual capture |
| `enable-stripe.sh` | Adds `pp_stripe_stripe` to every region through the admin API |
| `setup-tax-promo.sh` | Adds an 8.25 % US tax rate and a 10 % order promotion `SPIKE10` (the seed has neither) |
| `../app/utils/spike-wallet.ts` | The mapping from Express Checkout Element events to Store API calls |
| `../app/pages/spike/wallet.vue` | Bare page at `/spike/wallet`, with query switches for the experiments (see its header) |
| `../app/pages/spike/wallet-return.vue` | Return route that completes the cart named in the URL |
| `probe-medusa.mjs` | The Medusa half of the flow without a browser |
| `probe-complete.mjs` | What cart completion answers for each payment intent state, on retry and in parallel |
| `probe-totals.mjs` | Which sums of Store API fields equal `cart.total`, with tax and a promotion |
| `drive.mjs`, `link-session.mjs` | Headless Chromium drivers; `link-session.mjs` walks the Link sheet one step at a time over HTTP |
| `evidence/` | Logs of every run, with Stripe ids and secrets redacted |

## Run it

```bash
set -a; . api/.env; set +a   # STRIPE_API_KEY, STRIPE_WEBHOOK_SECRET (test mode)
MEDUSA_PORT=9023 STOREFRONT_URL=http://localhost:3023 docker compose up -d --build --wait
MEDUSA_URL=http://localhost:9023 sh spike/enable-stripe.sh
MEDUSA_URL=http://localhost:9023 sh spike/setup-tax-promo.sh   # optional
stripe listen --forward-to localhost:9023/hooks/payment/stripe_stripe

set -a; . ./.env; . api/.demo/storefront.env; set +a   # NUXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
NUXT_PUBLIC_MEDUSA_BACKEND_URL=$MEDUSA_BACKEND_URL NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=$MEDUSA_PUBLISHABLE_KEY pnpm dev --port 3023
```

Open `http://localhost:3023/spike/wallet`. In Link's test mode, any new email works, and the code is `000000`.
