#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
BUILD_DIR="$PROJECT_DIR/dist"

/usr/bin/time -p mkdir -p "$BUILD_DIR" "$OPENCODE_WEB_DIR"

if [[ -f package.json ]]; then
  if [[ -f package-lock.json ]]; then
    /usr/bin/time -p npm ci --no-audit --no-fund
  else
    /usr/bin/time -p npm install --no-audit --no-fund
  fi
fi

if [[ -f package.json ]] && /usr/bin/time -p node -e "process.exit(require('./package.json').scripts?.build ? 0 : 1)"; then
  /usr/bin/time -p npm run build
else
  /usr/bin/time -p cp index.html styles.css game.js "$BUILD_DIR/"
fi

/usr/bin/time -p test -f "$BUILD_DIR/index.html"
/usr/bin/time -p node -e 'const fs=require("node:fs"); const path=require("node:path"); const [project,directory,metadata]=process.argv.slice(1); fs.writeFileSync(path.join(metadata,"deployment-output.json"), JSON.stringify({project,directory:path.resolve(directory)}))' "$PROJECT_DIR" "$BUILD_DIR" "$OPENCODE_WEB_DIR"
/usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$BUILD_DIR"
