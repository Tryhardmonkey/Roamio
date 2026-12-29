#!/usr/bin/env bash
# Dev helpers for poking at the local API. Usage, in ANY terminal:  source scripts/dev-helpers.sh
# The accounts and password below are throwaway local ones. Never reuse them anywhere real.

ROAMIO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export API="${API:-http://localhost:8080/api}"
export J='Content-Type: application/json'
export DEV_PASSWORD='correct-horse-battery'

# login <email>  ->  prints an access token (empty if the login failed or was rate limited)
login() {
  curl -s -X POST "$API/auth/login" -H "$J" \
    -d "{\"email\":\"$1\",\"password\":\"$DEV_PASSWORD\"}" \
    | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4
}

# call <token> <METHOD> <path> [json-body]  ->  prints the response, then " -> <http status>"
call() {
  curl -s -w ' -> %{http_code}\n' -X "$2" "$API$3" -H "Authorization: Bearer $1" -H "$J" ${4:+-d "$4"}
}

# first_id  ->  reads JSON on stdin and prints the first "id" value
first_id() { grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4; }

# body <maxCompanions>  ->  JSON for a Lisbon trip with that many seats
body() {
  printf '{"title":"Chat test","destinationName":"Lisbon","destination":{"lat":38.72,"lng":-9.14},"startDate":"2027-03-10","endDate":"2027-03-17","budgetMin":500,"budgetMax":1500,"maxCompanions":%s,"pace":"BALANCED"}' "$1"
}

# tokens  ->  sets T1 (owner), T2 (companion), T3 (stranger). Tokens last 15 minutes: run it again if they expire.
tokens() {
  T1=$(login test@example.com); T2=$(login second@example.com); T3=$(login third@example.com)
  export T1 T2 T3
  echo "token lengths: T1=${#T1} T2=${#T2} T3=${#T3}   (0 means that login failed)"
}

# chat_demo  ->  creates a 2-seat trip owned by T1 and gets T2 accepted onto it. Sets TRIP and R2.
chat_demo() {
  TRIP=$(call "$T1" POST /trips "$(body 2)" | first_id)
  R2=$(call "$T2" POST /trips/"$TRIP"/requests '{}' | first_id)
  local res
  res=$(call "$T1" POST /requests/"$R2"/accept)
  case "$res" in
    *'"status":"ACCEPTED"'*) echo "accepted" ;;
    *) echo "ACCEPT FAILED: $res" ;;
  esac
  export TRIP R2
  echo "TRIP=$TRIP  R2=$R2"
}

# chat <token> <tripId> ["message"]  ->  the terminal chat client
chat() { (cd "$ROAMIO_ROOT" && npm run chat --workspace apps/api -- "$@" 2>&1 | grep --line-buffered -v '^$' | grep --line-buffered -v '^>'); }

# db "<sql>"  ->  runs SQL against the local database
db() { (cd "$ROAMIO_ROOT" && set -a && . apps/api/.env && set +a && psql "${DATABASE_URL%%\?*}" -c "$1"); }

# unlimit  ->  clears the rate-limit counters (you will hit login limits while testing)
unlimit() {
  (cd "$ROAMIO_ROOT" && docker compose exec -T redis redis-cli --scan --pattern 'ratelimit:*' \
    | xargs -r docker compose exec -T redis redis-cli del > /dev/null)
}