#!/usr/bin/env bash
# 1-bosqich "tayyor" mezonini curl bilan tekshiradi.
# Ishlatish: INTERNAL_API_KEY=... ./scripts/smoke.sh [BASE_URL]
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
if [ -z "${INTERNAL_API_KEY:-}" ]; then echo "INTERNAL_API_KEY o'rnatilmagan" >&2; exit 1; fi
TG_ID="${TG_ID:-100001}"
PDF="$(dirname "$0")/../docs/samples/mehnat-qoidalari.pdf"
AUTH=(-H "x-api-key: ${INTERNAL_API_KEY}" -H "x-telegram-id: ${TG_ID}")

echo "== /health"
curl -fsS "$BASE_URL/health"; echo

echo "== PDF yuklash"
DOC=$(curl -fsS "${AUTH[@]}" -F "file=@${PDF};type=application/pdf" "$BASE_URL/api/documents")
echo "$DOC"
DOC_ID=$(printf '%s' "$DOC" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).id))')

ask() {
  echo "== Savol: $1"
  node -e 'console.log(JSON.stringify({question: process.argv[1], documentIds: [process.argv[2]]}))' "$1" "$DOC_ID" |
    curl -fsS "${AUTH[@]}" -H "content-type: application/json" --data-binary @- "$BASE_URL/api/chat"
  echo
}

ask "Yillik ta'til necha kun?"            # kutiladi: 21 kun, 2-sahifa
ask "Масофадан ишлаш ҳафтасига неча кун?"  # kirill; kutiladi: 2 kun, 3-sahifa
ask "Kompaniya direktori kim?"            # kutiladi: found=false, "topilmadi"
