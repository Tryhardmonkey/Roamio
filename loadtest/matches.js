import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';
import { BASE_URL, BENCH_USER, buildSummary, login, pick, scenarios, summaryTrendStats, thresholds, logFailure } from './lib.js';

const MODE = __ENV.MODE || 'hot'; // hot: 5 trips, one limit. cold: 50 trips x random limits (~2,500 keys)
const LABEL = __ENV.LABEL || 'run';
const cacheHit = new Rate('cache_hit');

export const options = { scenarios: scenarios('run'), thresholds, summaryTrendStats };

export function setup() {
  const token = login(BENCH_USER);
  const res = http.get(`${BASE_URL}/api/trips/mine`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status !== 200) {
    throw new Error(`GET /api/trips/mine returned ${res.status}: ${String(res.body).slice(0, 120)}`);
  }
  const ids = res
    .json('trips')
    .filter((t) => t.title.indexOf('Bench seeker ') === 0)
    .map((t) => t.id);
  if (ids.length === 0) {
    throw new Error('No "Bench seeker" trips found. Run loadtest/seed.sql first.');
  }
  return { token: token, ids: ids };
}

export function run(data) {
  const id = MODE === 'cold' ? pick(data.ids) : pick(data.ids.slice(0, 5));
  const limit = MODE === 'cold' ? 1 + Math.floor(Math.random() * 50) : 10;

  const res = http.get(`${BASE_URL}/api/trips/${id}/matches?limit=${limit}`, {
    headers: { Authorization: `Bearer ${data.token}` },
    tags: { name: 'GET /api/trips/:id/matches' },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
  logFailure(res);
  cacheHit.add(res.headers['X-Cache'] === 'HIT');
}

export function handleSummary(data) {
  return buildSummary(data, { script: 'matches', mode: MODE, label: LABEL });
}