import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';
import { BASE_URL, BENCH_USER, buildSummary, login, pick, rand, scenarios, summaryTrendStats, thresholds, logFailure } from './lib.js';

const MODE = __ENV.MODE || 'hot'; // hot: 20 repeated queries. cold: a fresh random query every time.
const LABEL = __ENV.LABEL || 'run';
const cacheHit = new Rate('cache_hit');

const CITIES = [
  { lat: 48.8566, lng: 2.3522 }, { lat: 52.52, lng: 13.405 }, { lat: 40.4168, lng: -3.7038 },
  { lat: 41.9028, lng: 12.4964 }, { lat: 48.2082, lng: 16.3738 }, { lat: 50.0755, lng: 14.4378 },
  { lat: 52.3676, lng: 4.9041 }, { lat: 52.2297, lng: 21.0122 }, { lat: 47.4979, lng: 19.0402 },
  { lat: 37.9838, lng: 23.7275 },
];

export const options = { scenarios: scenarios('run'), thresholds, summaryTrendStats };

export function setup() {
  return login(BENCH_USER);
}

function nextQuery() {
  if (MODE === 'cold') {
    return { lat: rand(36, 58).toFixed(4), lng: rand(-8, 28).toFixed(4), radiusKm: Math.floor(rand(100, 300)) };
  }
  const city = pick(CITIES);
  return { lat: city.lat, lng: city.lng, radiusKm: pick([150, 300]) };
}

export function run(token) {
  const q = nextQuery();
  const res = http.get(`${BASE_URL}/api/trips?lat=${q.lat}&lng=${q.lng}&radiusKm=${q.radiusKm}&limit=12`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { name: 'GET /api/trips' }, // one name, not one URL per query
  });
  check(res, { 'status 200': (r) => r.status === 200 });
  logFailure(res);
  cacheHit.add(res.headers['X-Cache'] === 'HIT');
}

export function handleSummary(data) {
  return buildSummary(data, { script: 'search', mode: MODE, label: LABEL });
}