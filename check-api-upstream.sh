#!/bin/sh
# Stops the container with a clear message instead of an admin that cannot log in.
set -eu

if ! printf '%s' "${API_UPSTREAM:-}" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$'; then
  echo "API_UPSTREAM must be the address of persefona-api for this server, without a path or a trailing slash, e.g. http://api.railway.internal:3001" >&2
  exit 1
fi
