#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
#
# Backend liveness probe for GET /health. Resolve PORT from the same sources the
# application uses, in the same precedence, so an override does not leave the
# container reporting a port the process is not listening on:
#   1. PORT from the container environment (authoritative, as dotenv without
#      override behaves and as Kubernetes/Compose inject it)
#   2. PORT from /app/.env, the file main.ts (dotenv) and ConfigModule load
#   3. the code default, 3015
resolve_port() {
  if [ -n "${PORT:-}" ]; then
    printf '%s' "$PORT"
    return
  fi
  if [ -f /app/.env ]; then
    node -e 'try{const d=require("/app/node_modules/dotenv").config({path:"/app/.env"});process.stdout.write((d.parsed&&d.parsed.PORT)||"")}catch(e){}' 2>/dev/null
    return
  fi
  printf '%s' ""
}

target_port="$(resolve_port)"
exec wget -qO- "http://127.0.0.1:${target_port:-3015}/health" >/dev/null
