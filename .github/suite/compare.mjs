// Same bytes, or only rows added whose every amount is zero: anything else is printed and fails.
import { existsSync, readFileSync } from 'node:fs';
const read = (d, n, x) => readFileSync(`/tmp/${d}/${n}.${x}`, 'utf8');
const zero = (x) => Array.isArray(x) ? x.every(zero) : x && typeof x === 'object' ? Object.entries(x).every(([k, v]) => ['depth', 'code', 'account', 'line', 'id', 'name', 'label'].includes(k) || zero(v)) : typeof x !== 'number' || x === 0;
// Read models this stage adds, each named by hand: a new key of that name is told and passes. Anything changed or lost still fails.
const named = readFileSync(new URL('./newkeys.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
let bad = 0;
for (const n of process.argv.slice(2)) {
  if (read('new', n, 'exit').trim() !== '0') { bad++; console.log(`EXAMPLE ${n} FAILED`, read('new', n, 'err').slice(-800)); continue; }
  if (!existsSync(`/tmp/old/${n}.json`)) { console.log(`EXAMPLE ${n} new, exit 0`); continue; }
  const [a, b] = [read('old', n, 'json'), read('new', n, 'json')];
  if (a === b) { console.log(`EXAMPLE ${n} same`); continue; }
  const out = [], tally = { zeroRows: 0, zeroKeys: 0, named: 0 };
  const cmp = (x, y, p) => {
    if (out.length > 12) return;
    if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length) {
      const left = x.map((v) => JSON.stringify(v)), rest = [];
      for (const v of y) { const i = left.indexOf(JSON.stringify(v)); if (i >= 0) left.splice(i, 1); else rest.push(v); }
      for (const v of rest) if (zero(v)) tally.zeroRows++; else out.push(`${p} added ${JSON.stringify(v).slice(0, 160)}`);
      if (left.length) out.push(`${p} lost ${left[0].slice(0, 160)}`);
    } else if (x && y && typeof x === 'object' && typeof y === 'object') {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!(k in x)) { if (named.includes(k)) tally.named++; else if (zero(y[k])) tally.zeroKeys++; else out.push(`${p}.${k} new`); } else if (!(k in y)) out.push(`${p}.${k} lost`); else cmp(x[k], y[k], `${p}.${k}`);
    } else if (x !== y) out.push(`${p}: ${String(x).slice(0, 60)} -> ${String(y).slice(0, 60)}`);
  };
  const parse = (t) => { try { return JSON.parse(t); } catch { return t.trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return l; } }); } };
  cmp(parse(a), parse(b), '$');
  console.log(`EXAMPLE ${n} ${out.length ? 'DIFFERS' : 'only empty rows'} ${JSON.stringify(tally)}`, out.join('\n   ')); if (out.length) bad++;
}
process.exit(bad ? 1 : 0);
