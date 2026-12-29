#!/usr/bin/env bash
# One-command start for macOS / Linux: installs (first time), builds, and serves the app.
set -e
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "Installing packages (first time only)..."
  npm install
fi
echo "Building..."
npm run build
echo ""
echo "Open http://localhost:4173 in Chrome. Press Ctrl+C to stop."
npx vite preview --port 4173 --host
