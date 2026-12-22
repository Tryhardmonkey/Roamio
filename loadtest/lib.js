import http from 'k6/http';

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
export const BENCH_USER = { email: 'second@example.com', password: 'correct-horse-battery' };

export function login(user) {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify(user), {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'POST /api/auth/login' },
  });
  if (res.status !== 200) {
    throw new Error(`login failed: ${res.status} ${res.body}`);
  }
  return res.json('accessToken');
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const rand = (min, max) => min + Math.random() * (max - min);

// A short unmeasured warm-up, then the measured phase. Only phase:main is reported.
export function scenarios(execName) {
  const vus = Number(__ENV.VUS || 20);
  const duration = __ENV.DURATION || '30s';
  return {
    warmup: { executor: 'constant-vus', exec: execName, vus: 5, duration: '10s', tags: { phase: 'warmup' } },
    main: { executor: 'constant-vus', exec: execName, vus: vus, duration: duration, startTime: '10s', tags: { phase: 'main' } },
  };
}

// Thresholds are loose sanity limits; they also create the phase:main sub-metrics we report.
export const thresholds = {
  'http_req_failed{phase:main}': ['rate<0.01'],
  'http_req_duration{phase:main}': ['p(95)<5000'],
  'http_reqs{phase:main}': ['count>0'],
  'cache_hit{phase:main}': ['rate>=0'],
};

export const summaryTrendStats = ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'];

export function buildSummary(data, meta) {
  const m = data.metrics;
  const v = (name, key) => {
    const metric = m[name];
    return metric && metric.values && metric.values[key] !== undefined ? metric.values[key] : null;
  };
  const result = {
    script: meta.script,
    mode: meta.mode,
    label: meta.label,
    rep: Number(__ENV.REP || 1),
    requests: v('http_reqs{phase:main}', 'count'),
    rps: v('http_reqs{phase:main}', 'rate'),
    avg: v('http_req_duration{phase:main}', 'avg'),
    p50: v('http_req_duration{phase:main}', 'med'),
    p90: v('http_req_duration{phase:main}', 'p(90)'),
    p95: v('http_req_duration{phase:main}', 'p(95)'),
    p99: v('http_req_duration{phase:main}', 'p(99)'),
    max: v('http_req_duration{phase:main}', 'max'),
    errorRate: v('http_req_failed{phase:main}', 'rate'),
    hitRate: v('cache_hit{phase:main}', 'rate'),
  };

  const f = (n) => (n === null ? 'n/a' : n.toFixed(1));
  const pct = (n) => (n === null ? 'n/a' : (n * 100).toFixed(1) + '%');
  const text =
    `\n${meta.label} | ${meta.script} | ${meta.mode}\n` +
    `  requests ${f(result.requests)} | ${f(result.rps)} req/s | errors ${pct(result.errorRate)} | cache hits ${pct(result.hitRate)}\n` +
    `  latency ms: p50 ${f(result.p50)} | p90 ${f(result.p90)} | p95 ${f(result.p95)} | p99 ${f(result.p99)} | max ${f(result.max)}\n`;

  const out = { stdout: text };
  out[`results/${meta.label}-${meta.script}-${meta.mode}-r${result.rep}.json`] = JSON.stringify(result, null, 2);
  return out;
}

let logged = 0; // each k6 VU has its own copy of this module, so this is per VU

export function logFailure(res) {
  if (res.status !== 200 && logged < 3) {
    logged++;
    console.error(`unexpected status ${res.status}: ${String(res.body).slice(0, 120)}`);
  }
}