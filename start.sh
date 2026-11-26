#!/usr/bin/env bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js 20+"; exit 1; }
[ -f .env ] || { cp .env.example .env; sed -i "s/replace-this-with-a-long-random-secret/$(head -c 36 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 48)/" .env; }
[ -d node_modules ] || npm install --omit=dev
npm start
