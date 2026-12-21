#!/usr/bin/env bash
set -euo pipefail
python -m pip install --disable-pip-version-check --only-binary=:all: -r requirements.txt
python -m pip check
cd frontend
npm ci --include=dev --no-fund --no-audit
npm run build
test -s dist/index.html
