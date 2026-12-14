import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('rejects omissions, duplicates, unexpected names and skipped tests on the actual check path', () => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'denovo-shards-'));
  const write = (name: string, data: unknown) => writeFileSync(resolve(cwd, '.verify', name + '.json'), JSON.stringify(data));
  const check = () => spawnSync(process.execPath, [resolve(import.meta.dirname, '../../partitions.ts')], { cwd, encoding: 'utf8' });
  try {
    mkdirSync(resolve(cwd, '.verify'));
    const file = resolve(cwd, 'example.test.ts');
    const unit = (title: string) => ({ success: true, testResults: [{ name: file, status: 'passed', assertionResults: [{ title, ancestorTitles: [], status: 'passed' }] }] });
    const spec = (id: string, status = 'passed') => ({ id, title: id, tests: [{ projectId: 'web', results: [{ status }] }] });
    const report = (...specs: ReturnType<typeof spec>[]) => ({ errors: [], suites: [{ specs }] });
    write('unit-list', ['a','b'].map(name => ({ file, name })));
    write('unit-1', unit('a'));
    write('unit-2', unit('b'));
    write('browser-list', report(spec('c'), spec('d')));
    write('browser-1', report(spec('c')));
    write('browser-2', report(spec('d')));
    expect(check().status).toBe(0);
    for (const title of ['a', 'extra']) {
      write('unit-2', unit(title));
      expect(check().stderr).toContain('Duplicate or unexpected');
    }
    write('unit-2', unit('b'));
    write('browser-2', report(spec('d','skipped')));
    expect(check().status).toBe(1);
    write('browser-2', report(spec('d')));
    write('browser-list', report(spec('c'), spec('d'), spec('e')));
    expect(check().stderr).toContain('Missing Playwright');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
