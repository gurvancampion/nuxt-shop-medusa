#!/bin/sh
# Spike #23: a default tax rate of 8.25 % on the US tax region and a 10 %
# order promotion `SPIKE10`, through the admin API, to test line items and
# totals with tax and a discount. The demo seed has neither.
# Usage: MEDUSA_URL=http://localhost:9023 sh spike/setup-tax-promo.sh
set -eu
URL=${MEDUSA_URL:-http://localhost:9000}
J() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(eval(process.argv[1]))})' "$1"; }
TOKEN=$(curl -sf -X POST "$URL/auth/user/emailpass" -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"supersecret"}' | J 'j.token')
H="authorization: Bearer $TOKEN"
TR=$(curl -sf "$URL/admin/tax-regions?country_code=us&fields=id" -H "$H" | J 'j.tax_regions[0].id')
curl -sf -X POST "$URL/admin/tax-rates" -H "$H" -H 'content-type: application/json' \
  -d "{\"tax_region_id\":\"$TR\",\"rate\":8.25,\"code\":\"US-SPIKE\",\"name\":\"US sales tax (spike)\",\"is_default\":true}" | J 'JSON.stringify({rate:j.tax_rate.rate,code:j.tax_rate.code,is_default:j.tax_rate.is_default})'
curl -sf -X POST "$URL/admin/promotions" -H "$H" -H 'content-type: application/json' \
  -d '{"code":"SPIKE10","type":"standard","status":"active","is_automatic":false,"application_method":{"type":"percentage","target_type":"order","allocation":"across","value":10}}' \
  | J 'JSON.stringify({code:j.promotion.code,status:j.promotion.status,value:j.promotion.application_method.value,target:j.promotion.application_method.target_type})'
