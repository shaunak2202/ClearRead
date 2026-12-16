#!/bin/bash
# Builds clearread-extension.zip for the Chrome Web Store.
# The store build drops the dev "key" and uses the OAuth client registered to the store item ID.
set -e
cd "$(dirname "$0")"
STORE_CLIENT_ID="119118116783-dktvg2s4k413d9cujp8e2080vh6lubp1.apps.googleusercontent.com"
npm run build:prod
TMP=$(mktemp -d)
cp -r dist icons popup.html "$TMP/"
python3 - "$TMP" "$STORE_CLIENT_ID" <<'PY'
import json, sys
m = json.load(open("manifest.json"))
m.pop("key", None)
m["oauth2"]["client_id"] = sys.argv[2]
json.dump(m, open(sys.argv[1] + "/manifest.json", "w"), indent=2)
PY
OUT="$PWD/clearread-extension.zip"
(cd "$TMP" && zip -qr store.zip . -x '*.DS_Store' '*.map' && cp store.zip "$OUT")
echo "Wrote $OUT"
