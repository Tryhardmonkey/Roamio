# Roamio

Find travel companions by destination, dates, budget and interests.

![CI](https://github.com/<your-username>/<repo>/actions/workflows/ci.yml/badge.svg)

Roamio is a full-stack portfolio project built to practise production-style backend engineering:
geospatial search with PostGIS, a Redis-backed cache and rate limiter, background jobs with BullMQ,
real-time chat with Socket.IO that works across several API instances, and a load-tested Nginx front end.

> **Status:** the API, background jobs and real-time layer are complete. The web UI for requests,
> notifications and chat is in progress. Next: load balancing across two API replicas, TLS, production
> images and deployment. See the [roadmap](#roadmap).

<!-- Add a screenshot or a short GIF of two browser windows chatting here. -->

## Features

- **Accounts:** register and log in; short-lived access tokens plus rotating refresh tokens.
- **Profiles:** display name, bio, interests, travel pace and a home location.
- **Trips:** create, edit and delete trips with a destination, dates, budget range and number of seats.
- **Search:** find other people's open trips within a radius of any point, filtered by date overlap, budget overlap and pace, with cursor pagination.
- **Matching:** every trip gets a ranked list of compatible trips, each with a score breakdown (dates, proximity, budget, shared interests).
- **Companion requests:** ask to join a trip; the owner accepts or declines; a companion can withdraw. A trip fills up and reopens automatically, and can never be over-booked.
- **Notifications:** in-app notifications plus email, delivered by a background worker.
- **Trip chat:** real-time chat for the owner and accepted companions, with stored history.
- **Live updates:** notification and membership changes are pushed over the same WebSocket connection.

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>React SPA"] -->|"HTTP + WebSocket"| Nginx
    subgraph Compose["Docker Compose"]
        Nginx -->|"/"| Web["web<br/>Vite dev server"]
        Nginx -->|"/api/*"| API["api<br/>Express + Socket.IO"]
        API --> PG[("PostgreSQL 16<br/>+ PostGIS")]
        API --> Redis[("Redis")]
        Worker["worker<br/>BullMQ"] --> Redis
        Worker --> PG
        Worker -->|SMTP| Mailpit["Mailpit<br/>(dev mail catcher)"]
    end
```

Redis does five jobs: refresh-token allowlist, cache, rate-limit counters, BullMQ queues and the
Socket.IO adapter. Nginx strips the `/api` prefix, so the API itself serves `/trips`, `/auth` and so on.

When a request is accepted, the notification is stored in the same database transaction as the change,
and everything slow or unreliable happens afterwards:

```mermaid
sequenceDiagram
    participant O as Owner
    participant API
    participant DB as PostgreSQL
    participant Q as Redis (BullMQ)
    participant W as Worker
    participant M as Mail server
    O->>API: POST /requests/:id/accept
    API->>DB: BEGIN, lock trip row, update request, insert notification, COMMIT
    API-->>O: 200 OK
    API->>Q: enqueue email job (best effort)
    API->>API: domain event, live push over Socket.IO
    W->>Q: take job
    W->>DB: load notification (skip if already SENT)
    W->>M: send email
    W->>DB: mark SENT
    Note over W,Q: Failures retry with exponential backoff, then move to a dead-letter queue.<br/>A sweeper re-enqueues anything committed but never queued.
```

## Tech stack

| Layer | Choices |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Zustand, React Router |
| API | Node.js, Express 5, TypeScript (ESM, strict), Zod, Pino, Helmet |
| Database | PostgreSQL 16 + PostGIS, Prisma 6 (raw SQL for geography columns) |
| Redis | ioredis; cache, sessions, rate limiting; BullMQ queues; Socket.IO adapter |
| Real time | Socket.IO with the Redis adapter |
| Jobs | BullMQ worker process, Nodemailer, Mailpit in development |
| Edge | Nginx reverse proxy with upstream keep-alive and WebSocket proxying |
| Tooling | Docker Compose (developed on rootless Podman), GitHub Actions, ESLint, Prettier |
| Testing | Vitest, Supertest, k6 |

## Getting started

Prerequisites: Node.js 22, and Docker or Podman with the Compose plugin.

```bash
git clone https://github.com/<your-username>/<repo>.git roamio && cd roamio
npm ci

cp apps/api/.env.example apps/api/.env
# Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (32+ characters each), for example:
#   openssl rand -base64 48

docker compose up --build -d

# First run only: create the schema. DATABASE_URL in .env points at localhost:5432.
cd apps/api && npx prisma migrate deploy && cd ../..

# Optional sample data:
cd apps/api && npx prisma db seed && cd ../..
```

| What | Where |
| --- | --- |
| App | http://localhost:8080 |
| API health | http://localhost:8080/api/health/ready |
| Dev mailbox (all outgoing email) | http://localhost:8025 |

Nginx is published on port **8080** rather than 80, so everything works under rootless Podman.
Register a user in the UI to get started.

### Configuration

All of it lives in `apps/api/.env` (see `.env.example`), validated with Zod at startup.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. `localhost` from your machine, `postgres` inside Compose (set by Compose). |
| `REDIS_URL` | Redis connection string. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Token signing secrets, at least 32 characters each. |
| `CORS_ORIGIN`, `PORT`, `LOG_LEVEL` | Usual server settings. |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | Outgoing email (Mailpit in development). |
| `RATE_LIMIT_ENABLED` | `false` disables rate limiting (used for load tests). |
| `CACHE_ENABLED` | `false` bypasses the Redis cache (used for benchmarks). |

### Common commands

```bash
npm run lint && npm run typecheck           # static checks (both workspaces)
npm test --workspace apps/api               # unit tests (no services needed)
RUN_REDIS_TESTS=1 npm test --workspace apps/api -- rate-limiter   # real-Redis tests of the Lua limiter

source scripts/dev-helpers.sh               # shell helpers for poking at the API (login, call, chat, ...)
docker compose logs -f api worker           # follow the API and the background worker
docker compose run --rm --no-deps worker npm run dlq -- list      # inspect the dead-letter queue
```

## Project structure

```text
apps/
  api/
    prisma/            schema, migrations, seed
    src/
      config/          env validation, rate-limit rules
      lib/             prisma, redis, cache, rate limiter, mailer, events, logger
      middleware/      auth, validation, rate limiting, error handler
      modules/         auth, profiles, trips, matching, requests, notifications, chat
      queue/           BullMQ connection and queues
      realtime/        Socket.IO server, rooms, event bridge
      scripts/         dead-letter queue tool, terminal chat client
      server.ts        HTTP and Socket.IO entry point
      worker.ts        background worker entry point
  web/                 React single-page app (feature-based folders)
infra/nginx/           Nginx configuration
loadtest/              k6 scripts, seed data, benchmark runner
scripts/               developer helper scripts
docker-compose.yml
```

## API overview

All routes are under `/api`. Everything except register, login, refresh and the health checks needs
`Authorization: Bearer <access token>`.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; `GET /auth/me` |
| Profile | `GET /profiles/me`, `PUT /profiles/me` |
| Trips | `POST /trips`; `GET /trips` (search); `GET /trips/mine`; `GET, PUT, DELETE /trips/:id` |
| Matching | `GET /trips/:id/matches` |
| Requests | `POST, GET /trips/:id/requests`; `GET /requests/mine`; `POST /requests/:id/accept`, `/decline`, `/cancel` |
| Notifications | `GET /notifications`; `POST /notifications/:id/read`, `/notifications/read-all` |
| Chat | `GET /trips/:id/messages` (history); Socket.IO at `/api/socket.io` (`trip:join`, `message:send`, `message:new`, `notification:new`) |
| Health | `GET /health`, `GET /health/ready` |

Search parameters: `lat`, `lng`, `radiusKm`, `from`, `to`, `minBudget`, `maxBudget`, `pace`, `limit`, `cursor`.

## Data model

```mermaid
erDiagram
    USERS ||--o| PROFILES : has
    USERS ||--o{ TRIPS : owns
    USERS ||--o{ COMPANION_REQUESTS : sends
    TRIPS ||--o{ COMPANION_REQUESTS : receives
    USERS ||--o{ NOTIFICATIONS : receives
    TRIPS ||--o{ MESSAGES : contains
    USERS ||--o{ MESSAGES : writes
    TRIPS {
        uuid id PK
        uuid owner_id FK
        text title
        geography destination
        date start_date
        date end_date
        int budget_min
        int budget_max
        int max_companions
        enum status "OPEN, CLOSED, CANCELLED"
    }
    COMPANION_REQUESTS {
        uuid id PK
        uuid trip_id FK
        uuid sender_id FK
        enum status "PENDING, ACCEPTED, DECLINED, CANCELLED"
    }
```

Profiles hold interests (with a GIN index) and a home location. Trips have a GiST index on `destination`.
Check constraints in the database enforce date order, budget range and seat count. A request is unique per
sender and trip.

## Design decisions

**Authentication.** Passwords are hashed with argon2id. A 15-minute access token is held only in memory on
the client. A 7-day refresh token lives in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`, and
each refresh rotates it. Valid refresh-token ids are allowlisted in Redis, so logout and rotation take effect
immediately. The client shares one in-flight refresh between concurrent 401s, because refresh tokens are
single use. Login runs a dummy hash for unknown emails, so response time doesn't reveal which emails exist.

**Geospatial search.** Destinations are PostGIS `geography` points. Searches use `ST_DWithin`, which can use
the GiST index (`ST_Distance < x` cannot, which an `EXPLAIN` comparison shows). Prisma can't write geography
columns, so those paths use parameterised raw SQL. Results use keyset (cursor) pagination on
`(sort value, id)`: stable under inserts and constant cost per page, unlike `OFFSET`.

**Matching.** A pure function scores two trips from date overlap, budget overlap, proximity (haversine) and
Jaccard similarity of interests. Trips with no shared days, or further apart than 300 km, are excluded.
The response includes the score breakdown, so rankings are explainable. SQL narrows the candidates and
TypeScript ranks them.

**Caching.** Search and match results use cache-aside with TTLs. Instead of deleting keys, every key includes
a global version number that any trip or profile write increments: simple, never stale, and
favouring read-heavy workloads. The cache fails open: if Redis is down, requests fall back to the database.

**Rate limiting.** A sliding-window limiter runs as an atomic Lua script in Redis, using Redis's clock so
multiple API instances agree. Login is limited per IP and per IP-and-email (so an attacker can't lock a victim
out). Registration, request creation, chat messages and socket handshakes have their own limits. Login and
registration fail closed if Redis is down, and the general API limiter fails open.

**Companion requests and concurrency.** Every request transition runs in a transaction that locks the trip
row (`SELECT ... FOR UPDATE`) and re-reads the request under the lock. Two concurrent accepts for the last
seat can't both succeed, which was verified with parallel requests. A pure transition table decides what is
legal. Strangers get a 404 for requests that aren't theirs.

**Notifications.** The notification row is written in the same transaction as the state change (the
transactional outbox idea), so a committed change always has its notification. Email goes through a BullMQ
queue with 5 attempts and exponential backoff, then a dead-letter queue with a CLI to inspect and re-drive it.
Jobs are keyed by notification id and idempotent, and a periodic sweeper re-enqueues anything that was
committed but never queued, so a crash or a Redis outage at the wrong moment can't lose a notification.
The worker runs as a separate process and shuts down gracefully.

**Real time.** Socket.IO uses the Redis adapter, so a message sent through one API instance reaches clients
connected to another. Sockets authenticate with the access token in the handshake (not a cookie, which rules
out cross-site WebSocket hijacking), token expiry is re-checked on every event, and trip membership is
re-checked in the database on every message. When a companion withdraws, their sockets are removed from
the trip room on every instance. Clients use WebSocket only, which avoids sticky sessions when load
balancing.

**Nginx.** Nginx proxies `/api` and the WebSocket path, and keeps a pool of upstream connections open (see the
performance section for why that matters).

## Performance

Load tests use [k6](https://k6.io) against the development stack (Nginx, one API instance, PostgreSQL/PostGIS,
Redis), with 20 virtual users, a 10 s warm-up and a 30 s measured phase. Data: 20,000 trips clustered across
Europe, plus 50 seeker trips. Each row is the **median of 3 runs**, alternating cache-off and cache-on between
repeats; the p95 column shows the min-max range. Rate limiting is off for the cache comparison. Scripts and
seed data are in [`loadtest/`](loadtest/).

| Endpoint | Workload | Cache | Req/s | p50 (ms) | p95 (ms) [range] | p99 (ms) | Hit rate |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Search | hot (20 repeated queries) | off | 553 | 26.1 | 38.8 [36.9-42.2] | 44.8 | 0% |
| Search | hot (20 repeated queries) | on | 1134 | 12.2 | 18.2 [17.9-18.2] | 21.8 | 100% |
| Search | unique (every query new) | off | 573 | 24.7 | 38.9 [36.2-39.8] | 48.3 | 0% |
| Search | unique (every query new) | on | 493 | 29.3 | 42.8 [41.6-45.7] | 49.5 | 0% |
| Matches | hot (5 trips) | off | 307 | 47.8 | 63.1 [61.8-65.4] | 67.9 | 0% |
| Matches | hot (5 trips) | on | 822 | 17.2 | 24.6 [24.0-25.1] | 29.2 | 100% |
| Matches | wide (about 2,500 keys) | off | 263 | 56.2 | 72.1 [67.9-72.8] | 77.0 | 0% |
| Matches | wide (about 2,500 keys) | on | 642 | 21.3 | 33.3 [31.0-34.8] | 45.6 | 98% |

**What this shows**
- Caching match results cut p95 latency by 54-61% and raised throughput 2.4-2.7x. Ranking up to 500
  candidates in application code is expensive, so each cache hit saves a lot.
- Caching search helps when queries repeat (p95 down 53%, throughput 2.05x). On queries that never repeat it
  costs about 14% of throughput and about 10% of p95, because every request pays for a failed lookup and a
  write. From the measured costs, the search cache breaks even at a hit rate of roughly 15-25%.

**Rate limiting.** A 20 req/s flood against a 300/min limit allowed 299 requests and rejected 302; a
password-guessing run was cut off after 10 attempts. A rejected login takes about 2 ms versus about 53 ms for an
allowed one, because the argon2 hash is never computed, so an attacker's guesses become about 30x cheaper to
absorb.

**A bug the load test found.** The first cache-on runs returned 40-66% errors. Nginx logged
`connect() failed (99: Address not available)` with about 28,000 sockets in TIME_WAIT: by default Nginx opens a
new connection to the API for every request, which exhausts the ephemeral ports at roughly 500 req/s. Adding an
`upstream` block with `keepalive` (and a longer Node keep-alive timeout) brought errors to 0%.

**Caveats.** Single laptop, shared by the load generator, API and database; development containers with request
logging on; one data distribution. An earlier session measured the cache-off search baseline about 1.8x faster
for reasons I did not determine, so read the ratios rather than the absolute numbers. The "wide" matches
workload still reached a 98% hit rate, so the miss penalty on that endpoint is not measured. To be re-run
against production images and two replicas.

## Testing and CI

- **Unit tests (Vitest)** cover the pure logic: matching scores, the request state machine, token handling,
  cursors, the cache layer, the rate-limit middleware, notification delivery (including idempotency) and
  request schemas. They need no database or Redis.
- **Real-Redis tests** for the Lua rate limiter are opt-in (`RUN_REDIS_TESTS=1`).
- **Concurrency** (the last-seat race) is checked with parallel requests against the running stack.
- **GitHub Actions** runs install, `prisma generate`, lint, typecheck and the unit tests on every push and pull
  request.

## Development notes

Things worth knowing when running on Fedora with rootless Podman:

- Rootless Podman can't bind port 80, so Nginx is published on 8080.
- Bind mounts need the SELinux label (`:z`).
- Nginx resolves upstream addresses at startup: after recreating `api` or `web`, run
  `docker compose restart nginx` if you see a 502. (A runtime resolver is planned.) After editing
  `infra/nginx/nginx.dev.conf`, use `docker compose up -d --force-recreate nginx`.
- `prisma/` and the package files are not bind-mounted: after schema or dependency changes, run
  `docker compose up --build -d`, and run `npx prisma generate` locally after any `npm install`.
- The PostGIS image pre-installs extra extensions, so `prisma migrate dev` can report drift on a fresh
  database. Use `migrate deploy` for setup, and don't accept a reset prompt on a database you care about.
- `.dockerignore` uses `**/.env` patterns so secrets never end up in images.

## Roadmap

- [x] Foundation: monorepo, Compose stack, schema, CI
- [x] Authentication and profiles
- [x] Trips, geospatial search, matching
- [x] Redis caching, rate limiting, k6 benchmarks
- [x] Companion requests, notifications with a background worker, real-time chat (API)
- [ ] Web UI for requests, notifications and chat
- [ ] Nginx load balancing across two API replicas, runtime DNS resolver, TLS, edge rate limiting
- [ ] Production Dockerfiles, integration tests, metrics, security pass
- [ ] Deployment to a hardened VPS with GitHub Actions; re-run benchmarks against production images

## Known limitations

- Budgets are plain integers in a single unspecified currency.
- Destinations come from a built-in list of cities or raw coordinates; there is no geocoding or map picker.
- Chat has no typing indicators, read receipts or optimistic sending, and one chat per trip with no per-user mute.
- There is no email preference or unsubscribe setting yet.
- A CLOSED trip means "full"; owners cannot close a trip manually.
- Email is delivered at least once; in a rare crash window a duplicate is possible.

## Contributing and license

This is a personal portfolio project. Add a `LICENSE` file if you want others to reuse the code.