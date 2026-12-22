#!/usr/bin/env bash
# Ishlab turgan backendni boshidan oxirigacha tekshiradi: ulanish, yuklash, 3 ta savol, o'chirish.
# Ishlatish: CODE=<botdagi /connect kodi> ./scripts/smoke.sh [BASE_URL]
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
if [ -z "${CODE:-}" ]; then echo "CODE berilmagan: botda /connect yuborib, 6 xonali kodni oling" >&2; exit 1; fi
PDF="$(dirname "$0")/../docs/samples/mehnat-qoidalari.pdf"
field() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[process.argv[1]]))' "$1"; }

echo "== /health"
curl -fsS "$BASE_URL/health"; echo

echo "== Ulanish"
TOKEN=$(curl -fsS -H "content-type: application/json" -d "{\"code\":\"${CODE}\"}" "$BASE_URL/api/auth/connect" | field token)
AUTH=(-H "authorization: Bearer ${TOKEN}")
echo "ok"

echo "== PDF yuklash"
DOC=$(curl -fsS "${AUTH[@]}" -F "file=@${PDF};type=application/pdf" "$BASE_URL/api/documents")
echo "$DOC"
DOC_ID=$(printf '%s' "$DOC" | field id)
cleanup() {
  curl -fsS -X DELETE "${AUTH[@]}" "$BASE_URL/api/documents/$DOC_ID"
  echo "== Sinov hujjati o'chirildi"
}
trap cleanup EXIT

ask() {
  echo "== Savol: $1"
  node -e 'console.log(JSON.stringify({question: process.argv[1], documentIds: [process.argv[2]]}))' "$1" "$DOC_ID" |
    curl -fsS "${AUTH[@]}" -H "content-type: application/json" --data-binary @- "$BASE_URL/api/chat"
  echo
}

ask "Yillik ta'til necha kun?"            # kutiladi: 21 kun, 2-sahifa
ask "Масофадан ишлаш ҳафтасига неча кун?"  # kirill; kutiladi: 2 kun, 3-sahifa
ask "Kompaniya direktori kim?"            # kutiladi: found=false, "topilmadi"
