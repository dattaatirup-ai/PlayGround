#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
DIST_DIR="$PROJECT_DIR/dist"
DEPLOYMENT_FILE="/home/runner/work/_temp/omgithub-web/deployment-output.json"

# This static game has no third-party dependencies. Install only when a package
# manifest is introduced; keep all installed packages and build output in-project.
if [[ -f package.json ]]; then
  if [[ -f package-lock.json ]]; then
    /usr/bin/time -p npm ci
  else
    /usr/bin/time -p npm install
  fi
  if node -e "process.exit(require('./package.json').scripts?.build ? 0 : 1)"; then
    /usr/bin/time -p npm run build
  fi
fi

/usr/bin/time -p test -f public/index.html
/usr/bin/time -p mkdir -p "$DIST_DIR" "$(dirname "$DEPLOYMENT_FILE")"
/usr/bin/time -p rm -rf "$DIST_DIR"/*
/usr/bin/time -p cp -R public/. "$DIST_DIR/"
/usr/bin/time -p node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({project: process.argv[2], directory: process.argv[3]}, null, 2) + "\n")' "$DEPLOYMENT_FILE" "$PROJECT_DIR" "$DIST_DIR"

# Foreground server: the controller owns its lifecycle and can reuse a healthy instance.
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$DIST_DIR"
