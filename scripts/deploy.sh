#!/bin/bash
# Usage: scripts/deploy.sh [deploy_dir]
# Pulls the latest code, builds, and copies dist/ to deploy_dir.

DEFAULT_DEPLOY_DIR="/var/www/html/projects/super-mario"
DEPLOY_DIR="${1:-$DEFAULT_DEPLOY_DIR}"

# Run from the repo root regardless of where the script was invoked.
cd "$(dirname "$0")/.." || exit 1

git pull && npm install && npm run build && cp -R dist/* "$DEPLOY_DIR"/
