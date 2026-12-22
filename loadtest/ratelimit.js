import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';
import { BASE_URL, BENCH_USER, login } from './lib.js';

http.setResponseCallback(http.expectedStatuses(200, 401, 429));

const TARGET = __ENV.TARGET || 'api';
const allowed = new Counter('rl_allowed');
const blocked = new Counter('rl_blocked');
const allowedMs = new Trend('rl_allowed_ms', true);
const blockedMs = new Trend('rl_blocked_ms', true);
const ATTACKER = `attacker-${Date.now()}@example.com`;

export const options =
  TARGET === 'login'
    ? { scenarios: { login_attack: { executor: 'per-vu-iterations', vus: 1, iterations: 30, maxDuration: '60s', exec: 'loginAttack' } } }
    : {
        scenarios: {
          // 20 req/s for 30 s = 600 requests, against a limit of 300 per minute.
          api_flood: { executor: 'constant-arrival-rate', rate: 20, timeUnit: '1s', duration: '30s', preAllocatedVUs: 20, maxVUs: 50, exec: 'apiFlood' },
        },
      };

export function setup() {
  return TARGET === 'api' ? login(BENCH_USER) : null;
}

function record(res) {
  if (res.status === 429) {
    blocked.add(1);
    blockedMs.add(res.timings.duration);
  } else {
    allowed.add(1);
    allowedMs.add(res.timings.duration);
  }
}

export function apiFlood(token) {
  record(http.get(`${BASE_URL}/api/trips/mine`, { headers: { Authorization: `Bearer ${token}` }, tags: { name: 'GET /api/trips/mine' } }));
}

export function loginAttack() {
  record(
    http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email: ATTACKER, password: 'wrong-password' }), {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'POST /api/auth/login' },
    }),
  );
}

export function handleSummary(data) {
  const m = data.metrics;
  const count = (n) => (m[n] ? m[n].values.count : 0);
  const ms = (n, k) => (m[n] && m[n].values[k] !== undefined ? m[n].values[k].toFixed(1) : 'n/a');
  const summary = {
    target: TARGET,
    allowed: count('rl_allowed'),
    blocked: count('rl_blocked'),
    allowedP50: ms('rl_allowed_ms', 'med'),
    allowedP95: ms('rl_allowed_ms', 'p(95)'),
    blockedP50: ms('rl_blocked_ms', 'med'),
    blockedP95: ms('rl_blocked_ms', 'p(95)'),
  };
  const out = {
    stdout:
      `\nrate limit demo (${TARGET})\n` +
      `  allowed ${summary.allowed} | blocked (429) ${summary.blocked}\n` +
      `  allowed latency ms: p50 ${summary.allowedP50} p95 ${summary.allowedP95}\n` +
      `  blocked latency ms: p50 ${summary.blockedP50} p95 ${summary.blockedP95}\n`,
  };
  out[`results/ratelimit-${TARGET}.json`] = JSON.stringify(summary, null, 2);
  return out;
}