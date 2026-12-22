#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results
chmod a+rwx results

if command -v k6 >/dev/null 2>&1; then
  exec k6 "$@"
fi
exec docker run --rm --network host -v "$PWD:/loadtest:z" -w /loadtest docker.io/grafana/k6 "$@"