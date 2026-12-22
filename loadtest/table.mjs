import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./results/', import.meta.url);

const all = readdirSync(dir)
  .filter((f) => f.endsWith('.json') && !f.startsWith('ratelimit') && !f.startsWith('smoke'))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

const valid = all.filter((r) => r.requests > 0);
if (valid.length < all.length) {
  console.error(`WARNING: ${all.length - valid.length} run(s) sent no requests and were skipped.`);
}

const groups = new Map();
for (const r of valid) {
  const key = `${r.script}|${r.mode}|${r.label}`;
  groups.set(key, [...(groups.get(key) ?? []), r]);
}

const median = (xs) => {
  const s = xs.filter((x) => x !== null).sort((a, b) => a - b);
  if (s.length === 0) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const n = (x, d = 1) => (x === null ? 'n/a' : x.toFixed(d));
const pct = (x) => (x === null ? 'n/a' : `${(x * 100).toFixed(0)}%`);

console.log('| Endpoint | Workload | Cache | Runs | Req/s | p50 (ms) | p95 (ms) [min-max] | p99 (ms) | Hit rate | Errors (max) |');
console.log('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

for (const key of [...groups.keys()].sort()) {
  const runs = groups.get(key);
  const { script, mode, label } = runs[0];
  const p95s = runs.map((r) => r.p95);
  console.log(
    `| ${script} | ${mode} | ${label === 'cache-on' ? 'on' : 'off'} | ${runs.length} | ` +
      `${n(median(runs.map((r) => r.rps)), 0)} | ${n(median(runs.map((r) => r.p50)))} | ` +
      `${n(median(p95s))} [${n(Math.min(...p95s))}-${n(Math.max(...p95s))}] | ${n(median(runs.map((r) => r.p99)))} | ` +
      `${pct(median(runs.map((r) => r.hitRate)))} | ${pct(Math.max(...runs.map((r) => r.errorRate ?? 0)))} |`,
  );
}