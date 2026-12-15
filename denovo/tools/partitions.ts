/** Compare actual CI passes with independent, unsharded discovery. No test dependencies needed. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

function read(name: string) {
  return JSON.parse(readFileSync(`.verify/${name}.json`, 'utf8'));
}

function complete(suite: string, expected: string[], parts: string[][]) {
  const actual = parts.flat();
  for (const [i, part] of parts.entries()) {
    assert(part.length > 0, `Empty ${suite} shard ${i + 1}`);
    console.log(`${suite} ${i + 1}/${parts.length} passed ${part.length}`);
  }
  assert.equal(new Set(expected).size, expected.length, `Duplicate ${suite} identities in discovery`);
  const remaining = new Set(expected);
  for (const id of actual) assert(remaining.delete(id), `Duplicate or unexpected ${suite} result: ${id}`);
  assert.equal(remaining.size, 0, `Missing ${suite} results: ${[...remaining].slice(0, 10).join(', ')}`);
  console.log(`${suite} passed all ${expected.length} exactly once`);
}

interface Assertion {
  ancestorTitles: string[];
  title: string;
  status: string;
}
interface UnitFile {
  name: string;
  status: string;
  assertionResults: Assertion[];
}
const unitId = (file: string, name: string) => `${relative('.', file)}: ${name}`;
const discovery: { file: string; name: string }[] = read('unit-list');
const shards = process.argv.includes('--local') ? [''] : ['-1', '-2'];
const units = shards.map((suffix, index) => {
  const report = read('unit' + suffix);
  assert.equal(report.success, true);
  const files: UnitFile[] = report.testResults;
  console.log(`Unit shard ${index + 1} ran ${files.length} files`);
  return files.flatMap((file) => {
    assert.equal(file.status, 'passed', file.name);
    return file.assertionResults.map((test) => {
      const id = unitId(file.name, [...test.ancestorTitles, test.title].join(' > '));
      assert.equal(test.status, 'passed', id);
      return id;
    });
  });
});
complete('Vitest', discovery.map(({ file, name }) => unitId(file, name)), units);

interface Suite {
  specs: {
    id: string;
    title: string;
    tests: { projectId: string; results: { status: string }[] }[];
  }[];
  suites?: Suite[];
}

function browsers(name: string, executed: boolean) {
  const report = read(name);
  assert.deepEqual(report.errors, []);
  const visit = (suites: Suite[]): string[] => suites.flatMap((suite) => [
    ...suite.specs.flatMap((spec) => spec.tests.map((test) => {
      if (executed) assert.deepEqual(test.results.map((result) => result.status), ['passed'], spec.title);
      return `${test.projectId}/${spec.id} ${spec.title}`;
    })),
    ...visit(suite.suites ?? []),
  ]);
  return visit(report.suites);
}
complete('Playwright', browsers('browser-list', false), shards.map(suffix => browsers('browser' + suffix, true)));
