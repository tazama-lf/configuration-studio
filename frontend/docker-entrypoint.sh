#!/bin/sh
# SPDX-License-Identifier: Apache-2.0

# Generate the runtime configuration consumed by index.html before the web
# server starts, and write serve's security headers config (issue #45) -
# serve sends none by default and has no CLI flag for them.

set -e

# The frontend may be served from a different origin than the API, so the CSP's
# connect-src must allow the configured backend origin. Derive it from
# VITE_API_BASE_URL when it is an absolute URL; empty/relative leaves only 'self'.
CONNECT_SRC="'self'"
API_BASE="${VITE_API_BASE_URL:-}"
case "$API_BASE" in
  http://*|https://*)
    SCHEME="${API_BASE%%://*}"
    AUTHORITY="${API_BASE#*://}"
    HOSTPORT="${AUTHORITY%%/*}"
    CONNECT_SRC="'self' ${SCHEME}://${HOSTPORT}"
    ;;
esac

cat > /app/dist/runtime-config.js <<EOF
window.RUNTIME_CONFIG = {
  API_BASE_URL: "${VITE_API_BASE_URL:-}",
  APP_TITLE: "${VITE_APP_TITLE:-Tazama Config Studio}",
  APP_ENV: "${VITE_APP_ENV:-production}",
  ALLOWED_HOSTS: "${VITE_ALLOWED_HOSTS:-all}"
};
EOF

cat > /app/serve.json <<EOF
{
  "headers": [
    {
      "source": "**/*",
      "headers": [
        { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src ${CONNECT_SRC}; frame-ancestors 'self'; base-uri 'self'; form-action 'self'" },
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "no-referrer" }
      ]
    }
  ]
}
EOF

exec "$@"