#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.."

REPEATS=${REPEATS:-3}

wait_ready() {
  for _ in $(seq 1 60); do
    curl -sf localhost:8080/api/health/ready >/dev/null && return 0
    sleep 1
  done
  echo "API did not become ready" >&2
  return 1
}

restart_api() {
  CACHE_ENABLED=$1 RATE_LIMIT_ENABLED=$2 docker compose up -d --force-recreate api
  sleep 2
  docker compose restart nginx
  wait_ready
}

flush_cache() {
  docker compose exec -T redis redis-cli --scan --pattern 'cache:*' \
    | xargs -r docker compose exec -T redis redis-cli del >/dev/null
}

for rep in $(seq 1 "$REPEATS"); do
  # Alternate which mode goes first, so machine drift doesn't favour one side.
  if (( rep % 2 )); then modes="false true"; else modes="true false"; fi
  for cache in $modes; do
    label=$([ "$cache" = true ] && echo cache-on || echo cache-off)
    restart_api "$cache" false
    for script in search matches; do
      for mode in hot cold; do
        flush_cache
        echo "=== rep $rep / $label / $script / $mode ==="
        ./loadtest/k6.sh run -e MODE=$mode -e LABEL=$label -e REP=$rep $script.js \
          || echo "(k6 reported a failed threshold or error)"
      done
    done
  done
done

restart_api true true
docker compose exec -T redis redis-cli --scan --pattern 'ratelimit:*' \
  | xargs -r docker compose exec -T redis redis-cli del >/dev/null
echo "Done. Results are in loadtest/results/. API restored to cache + rate limiting ON."