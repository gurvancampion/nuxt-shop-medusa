#!/bin/sh
# Spike #23: turns on Stripe on every region of the demo backend, next to the
# manual provider, through the admin API. Run after `docker compose up`.
# Usage: MEDUSA_URL=http://localhost:9023 sh spike/enable-stripe.sh
set -eu
URL=${MEDUSA_URL:-http://localhost:9000}
TOKEN=$(curl -sf -X POST "$URL/auth/user/emailpass" -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"supersecret"}' | node -e 'process.stdin.on("data",d=>console.log(JSON.parse(d).token))')
echo "Providers:"
curl -sf "$URL/admin/payments/payment-providers" -H "authorization: Bearer $TOKEN" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).payment_providers.map(p=>p.id+" enabled="+p.is_enabled).join("\n")))'
for id in $(curl -sf "$URL/admin/regions?fields=id" -H "authorization: Bearer $TOKEN" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).regions.map(r=>r.id).join(" ")))'); do
  curl -sf -X POST "$URL/admin/regions/$id?fields=name,currency_code,payment_providers.id" -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
    -d '{"payment_providers":["pp_system_default","pp_stripe_stripe"]}' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s).region;console.log(r.name,r.currency_code,r.payment_providers.map(p=>p.id).join(","))})'
done
