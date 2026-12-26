// filings.mts TREE YEARS SEED: the loan market beside the filings, as its own tool prints it (checklist B10)
import {spawnSync} from 'node:child_process';
const [,, tree, years, seed] = process.argv;
const x = spawnSync('pnpm', ['exec', 'tsx', 'bin/loan-market-filings.ts', '--years', years!, '--seed', seed!], { cwd: tree + '/packages/sim', encoding: 'utf8', maxBuffer: 1 << 28 });
for (const l of x.stdout.split('\n')) console.log('PLAY ' + l);
if (x.status !== 0) { console.log('BAD exit ' + x.status + ' ' + x.stderr.slice(-400)); process.exit(1); }
