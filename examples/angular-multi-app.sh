#!/usr/bin/env bash

# Serves several Angular apps at once, each on the port Portico gives it.

set -euo pipefail

apps=(apps/shell apps/auth apps/dashboard apps/profile)

trap 'kill $(jobs -p) 2>/dev/null' EXIT

for app in "${apps[@]}"; do
  port=$(npx portico --package "$app/package.json")
  echo "$app: http://localhost:$port"
  (cd "$app" && exec npx ng serve --port "$port") &
done

wait
