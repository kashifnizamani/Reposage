#!/bin/sh
# Applies pending database migrations, then starts the API.
set -e

echo "▶ Applying database migrations…"
npx prisma migrate deploy

echo "▶ Starting RepoSage API on port ${PORT:-3000}…"
if [ -f dist/main.js ]; then
  exec node dist/main.js
else
  # Older tsconfig.build.json layouts put the output under dist/src
  exec node dist/src/main.js
fi
