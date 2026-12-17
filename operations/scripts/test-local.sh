#!/usr/bin/env bash
# Complete local verification command. It intentionally does not start a
# remote service or read flavour credentials.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"

npm run typecheck
npm run lint
npm test
npm run build:local
