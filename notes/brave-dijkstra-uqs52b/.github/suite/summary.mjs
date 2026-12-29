import { existsSync, readFileSync } from 'node:fs';
const needs = JSON.parse(process.argv[2]);
if (needs.plan?.outputs?.tests === 'no') { for (const [k, v] of Object.entries(needs)) console.log('JOB', k, v.result); const good = Object.entries(needs).every(([k, v]) => v.result === 'success' || (v.result === 'skipped' && (needs.plan.outputs[k] === 'no' || ['static', 'unit', 'examples'].includes(k)))); console.log(good ? 'RESULT PASS, games alone: no test was asked for' : 'RESULT FAIL'); process.exit(good ? 0 : 1); }
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const allowed = readFileSync('../.github/suite/allowed.txt', 'utf8').split('\n').filter(Boolean);
const rel = (f) => f.replace(/^.*?\/denovo\/(?=packages|apps|tools)/, '');
const want = new Map(); for (const t of read('.verify/unit-list.json')) want.set(`${rel(t.file)}: ${t.name}`, 0);
const tests = []; let files = 0;
for (let i = 1; i <= 8; i++) { const f = `.verify/unit-${i}.json`; if (!existsSync(f)) { console.log('MISSING PART', i); continue; }
  for (const x of read(f).testResults) { files++; if (x.status !== 'passed' && !x.assertionResults.some((t) => t.status === 'failed')) console.log('FILE FAILED', rel(x.name), String(x.message).slice(0, 400));
    for (const t of x.assertionResults) tests.push({ id: `${rel(x.name)}: ${[...t.ancestorTitles, t.title].join(' > ')}`, status: t.status, ms: t.duration ?? 0, why: (t.failureMessages ?? []).join(' ').slice(0, 500) }); } }
for (const t of tests) want.set(t.id, (want.get(t.id) ?? -1000) + 1);
const odd = [...want].filter(([, n]) => n !== 1), failed = tests.filter((t) => t.status !== 'passed'), known = failed.filter((t) => allowed.includes(t.id));
console.log(`SUITE ${readFileSync('../.github/suite/tree.txt', 'utf8').trim()}`);
console.log(`TESTS ${tests.length} in ${files} files, passed ${tests.length - failed.length}, failed ${failed.length} (${known.length} expected), not run exactly once ${odd.length}`);
for (const t of failed) console.log(known.includes(t) ? 'EXPECTED' : 'FAILED', t.id, known.includes(t) ? '' : `\n   ${t.why}`);
for (const [id, n] of odd.slice(0, 10)) console.log('COUNT', n, id);
console.log('SLOWEST', tests.sort((a, b) => b.ms - a.ms).slice(0, 8).map((t) => `${(t.ms / 1000).toFixed(1)}s ${t.id.slice(-90)}`).join(' | '));
for (const [k, v] of Object.entries(needs)) console.log('JOB', k, v.result);
// A part that was not asked for is skipped; one that was must have passed.
const asked = needs.plan?.outputs ?? {}, done = (k) => asked[k] === 'yes' ? needs[k].result === 'success' : asked[k] === 'no' && needs[k].result === 'skipped';
let browser = needs.plan?.result === 'success';
if (asked.chain === 'yes' && String(asked.steps).includes('browser-list')) browser = existsSync('.verify/browser-list.json');
if (existsSync('.verify/browser-list.json')) { const walk = (s, f = []) => { for (const x of s.suites ?? []) walk(x, f); for (const x of s.specs ?? []) f.push(...x.tests.map((y) => `${x.file}:${x.line} ${x.title} ${y.projectName}`)); return f; };
  const all = walk(read('.verify/browser-list.json')), got = [1, 2, 3, 4].flatMap((n) => existsSync(`.verify/browser-${n}.json`) ? walk(read(`.verify/browser-${n}.json`)) : []), stats = [1, 2, 3, 4].map((n) => existsSync(`.verify/browser-${n}.json`) ? read(`.verify/browser-${n}.json`).stats : {});
  browser = all.length > 0 && got.length === all.length && new Set(got).size === got.length && all.every((x) => got.includes(x)) && stats.reduce((n, x) => n + (x.expected ?? 0), 0) === all.length;
  console.log(`TESTS browser ${got.length} of ${all.length}, passed ${stats.reduce((n, x) => n + (x.expected ?? 0), 0)}, each once: ${browser}`); }
const ok = browser && done('chain') && failed.length === known.length && !odd.length && tests.length > 0 && needs.static.result === 'success' && needs.examples.result === 'success' && done('play') && done('errors');
console.log(ok ? 'RESULT PASS' : 'RESULT FAIL'); process.exit(ok ? 0 : 1);
