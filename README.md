# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x';
import reactDom from 'eslint-plugin-react-dom';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

## Performance

Load tests use [k6](https://k6.io) against the development stack (Nginx, one API instance,
PostgreSQL/PostGIS, Redis), with 20 virtual users, a 10 s warm-up and a 30 s measured phase.
Data: 20,000 trips clustered across Europe, plus 50 seeker trips. Each row is the **median of 3 runs**,
alternating cache-off and cache-on between repeats; the p95 column shows the min-max range.
Rate limiting is off for the cache comparison. Scripts and seed data are in [`loadtest/`](loadtest/).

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
- Caching search helps when queries repeat (p95 down 53%, throughput 2.05x). On queries that never
  repeat it costs about 14% of throughput and about 10% of p95, because every request pays for a
  failed lookup and a write. From the measured costs, the search cache breaks even at a hit rate of
  roughly 15-25%.
- Cache entries are keyed by a global version counter, so any trip or profile write invalidates
  everything at once. It is simple and never serves stale data, but it favours read-heavy workloads.

**Rate limiting** (Redis sorted set + Lua, sliding window): a 20 req/s flood against a 300/min
limit allowed 299 requests and rejected 302; a password-guessing run was cut off after 10 attempts.
A rejected login takes about 2 ms versus about 53 ms for an allowed one, because the argon2 hash
is never computed, so an attacker's guesses become about 30x cheaper to absorb.

**A bug the load test found.** The first cache-on runs returned 40-66% errors. Nginx logged
`connect() failed (99: Address not available)` with about 28,000 sockets in TIME_WAIT: by default
Nginx opens a new connection to the API for every request, which exhausts the ephemeral ports at
roughly 500 req/s. Adding an `upstream` block with `keepalive` (and a longer Node keep-alive
timeout) brought errors to 0%.

**Caveats.** Single laptop, shared by the load generator, API and database; development containers
with request logging on; one data distribution. An earlier session measured the cache-off search
baseline about 1.8x faster for reasons I did not determine, so read the ratios rather than the
absolute numbers. The "wide" matches workload still reached a 98% hit rate, so the miss penalty on
that endpoint is not measured. To be re-run against production images and two replicas.