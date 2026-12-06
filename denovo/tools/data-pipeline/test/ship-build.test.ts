import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { BRANCH_FILE_COLUMNS, assetManifestSchema, currentDataSchema, encodeColumns, encodeNeighbors } from '@denovo/data-schema';
import { normalizeName } from '../src/institutions/names';
import { assemblableNames, generateName, nameHash, type NameBank } from '@denovo/config';
import { assetStrings, buildManifest, guardNameBank, NAME_BANK_PATH, runShippingStage, type ProcessedFile } from '../src/ship/build';
import { loadShippingConfig, shippingConfigSchema, type ShippingConfig } from '../src/ship/config';
import { renderShippingReport } from '../src/ship/report';

const bytes = (text: string) => new TextEncoder().encode(text);
const json = (file: string, value: unknown): ProcessedFile => ({ path: file, content: bytes(JSON.stringify(value)) });
const table = (file: string, columns: string[]): ProcessedFile => ({ path: file, content: encodeColumns(2, columns.map((name) => ({ name, type: 'f64' as const, values: [1, 2] }))) });

const CONFIG: ShippingConfig = shippingConfigSchema.parse({
  schemaVersion: 1,
  ship: [
    { path: 'geo/map.json', variant: 'desktop' },
    { path: 'geo/map.mobile.json', variant: 'mobile' },
    { path: 'institutions/banks.json' },
    { path: 'institutions/seeds.bin' },
    { path: 'geo/pairs.bin', numericOnly: true },
  ],
  exclude: [
    { path: 'private/', reason: 'Crosswalks' },
    { path: 'reports/', reason: 'Reports' },
    { path: 'manifest.json', reason: 'Written by this stage' },
  ],
  scan: { codeKeys: ['charter'], vocabulary: [] },
  budget: { initialLoadGzipBytes: 100_000 },
});
const REAL = new Set(['First Real Bank, N.A.', 'FNC'].map(normalizeName));
const FILES: ProcessedFile[] = [
  json('geo/map.json', { arcs: Array.from({ length: 400 }, (_, i) => [i, i * 7]) }),
  json('geo/map.mobile.json', { arcs: [[1, 2]] }),
  json('institutions/banks.json', { banks: [{ id: 0, name: 'Alderbrook Bank', charter: 'FNC' }] }),
  table('institutions/seeds.bin', ['cash', 'loans']),
  { path: 'geo/pairs.bin', content: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]) },
  json('private/id-crosswalk.json', { banks: [{ id: 0, name: 'First Real Bank, N.A.' }] }),
  { path: 'reports/institutions.html', content: bytes('<p>First Real Bank, N.A.</p>') },
];
const replace = (file: ProcessedFile) => FILES.map((entry) => (entry.path === file.path ? file : entry));

describe('asset manifest', () => {
  const assets = buildManifest(FILES, REAL, '2026-06-30', CONFIG);

  it('lists the shipped files in config order with size, gzipped size, hash and variant', () => {
    expect(assetManifestSchema.parse(assets.manifest)).toEqual(assets.manifest);
    expect(assets.manifest.assets.map((asset) => asset.path)).toEqual(CONFIG.ship.map((entry) => entry.path));
    expect(assets.shipped.map((file) => file.path)).toEqual(CONFIG.ship.map((entry) => entry.path));
    const map = FILES[0]?.content ?? new Uint8Array();
    expect(assets.manifest.assets[0]).toEqual({
      path: 'geo/map.json',
      bytes: map.length,
      gzipBytes: gzipSync(map, { level: 9 }).length,
      sha256: createHash('sha256').update(map).digest('hex'),
      variant: 'desktop',
    });
    expect(assets.manifest.assets.map((asset) => asset.variant)).toEqual(['desktop', 'mobile', 'all', 'all', 'all']);
  });

  it('keeps private files and reports back, with the reason', () => {
    expect(assets.summary.excluded).toEqual([
      { path: 'private/id-crosswalk.json', bytes: FILES[5]?.content.length, reason: 'Crosswalks' },
      { path: 'reports/institutions.html', bytes: FILES[6]?.content.length, reason: 'Reports' },
    ]);
  });

  it('names the version after the data date and the content', () => {
    expect(assets.manifest.dataVersion).toMatch(/^2026-06-30-[0-9a-f]{10}$/);
    expect(buildManifest([...FILES].reverse(), REAL, '2026-06-30', CONFIG).manifest.dataVersion).toBe(assets.manifest.dataVersion);
    const changed = buildManifest(replace(json('geo/map.mobile.json', { arcs: [[1, 3]] })), REAL, '2026-06-30', CONFIG);
    expect(changed.manifest.dataVersion).not.toBe(assets.manifest.dataVersion);
    // A file that does not ship does not change the version.
    const report = buildManifest(replace({ path: 'reports/institutions.html', content: bytes('<p>changed</p>') }), REAL, '2026-06-30', CONFIG);
    expect(report.manifest.dataVersion).toBe(assets.manifest.dataVersion);
  });

  it('adds up what each kind of client loads', () => {
    const size = (file: string) => assets.manifest.assets.find((asset) => asset.path === file)?.gzipBytes ?? 0;
    const shared = size('institutions/banks.json') + size('institutions/seeds.bin') + size('geo/pairs.bin');
    expect(assets.summary.initialLoad).toEqual({ desktop: shared + size('geo/map.json'), mobile: shared + size('geo/map.mobile.json'), limit: 100_000 });
    expect(assets.summary.gates.every((gate) => gate.pass)).toBe(true);
  });

  it('fails the budget for the client that goes over it', () => {
    const tight = buildManifest(FILES, REAL, '2026-06-30', { ...CONFIG, budget: { initialLoadGzipBytes: assets.summary.initialLoad.mobile } });
    expect(tight.summary.gates.map((gate) => gate.pass)).toEqual([true, true, false, true, true, true]);
  });

  it('stops when a file is neither shipped nor excluded, or a listed file was not built', () => {
    expect(() => buildManifest([...FILES, json('markets/new.json', {}), json('extra.json', {})], REAL, '2026-06-30', CONFIG)).toThrow(
      /neither ships nor excludes:\n {2}extra\.json\n {2}markets\/new\.json/,
    );
    expect(() => buildManifest(FILES.slice(1), REAL, '2026-06-30', CONFIG)).toThrow(/were not built:\n {2}geo\/map\.json/);
  });

  it('rejects a config that ships a file twice or ships an excluded file', () => {
    expect(() => buildManifest(FILES, REAL, '2026-06-30', { ...CONFIG, ship: [...CONFIG.ship, { path: 'geo/map.json', variant: 'all', numericOnly: false, exemptKeys: [] }] })).toThrow(/twice/);
    expect(() => buildManifest(FILES, REAL, '2026-06-30', { ...CONFIG, ship: [...CONFIG.ship, { path: 'private/id-crosswalk.json', variant: 'all', numericOnly: false, exemptKeys: [] }] })).toThrow(
      /listed to ship and also excluded by private\//,
    );
  });
});

describe('schema check', () => {
  const hcMeta = (overrides: Record<string, unknown> = {}) => ({
    schemaVersion: 1, count: 2, asOf: '2026-06-30', file: 'hc-seeds.bin', sourceColumn: 'source', sources: ['none', 'consolidated'],
    columns: [{ name: 'source', type: 'u8', unit: 'level', label: 'Which filing' }, { name: 'parentAssets', type: 'f64', unit: 'dollars', label: 'Parent assets' }],
    ...overrides,
  });
  const hcTable = (columns: { name: string; type: 'u8' | 'f64' | 'f32' }[], rows = 2): ProcessedFile => ({ path: 'institutions/hc-seeds.bin', content: encodeColumns(rows, columns.map((column) => ({ ...column, values: Array.from({ length: rows }, () => 1) }))) });
  const SOUND: ProcessedFile[] = [
    json('geo/map.json', { type: 'Topology', objects: { counties: {} }, arcs: [[[0, 0], [1, 1]]] }),
    { path: 'geo/pairs.bin', content: encodeNeighbors([{ a: 0, b: 1, miles: 12.5 }]) },
    { path: 'institutions/branches.bin', content: encodeColumns(1, BRANCH_FILE_COLUMNS.map((column) => ({ name: column.name, type: column.type, values: [1] }))) },
    json('institutions/hc-seeds.json', hcMeta()),
    hcTable([{ name: 'source', type: 'u8' }, { name: 'parentAssets', type: 'f64' }]),
  ];
  const STRICT: ShippingConfig = shippingConfigSchema.parse({
    schemaVersion: 1,
    ship: [
      { path: 'geo/map.json', schema: 'topology' },
      { path: 'geo/pairs.bin', schema: 'neighbors', numericOnly: true },
      { path: 'institutions/branches.bin', schema: 'branches' },
      { path: 'institutions/hc-seeds.json', schema: 'hcSeeds' },
      { path: 'institutions/hc-seeds.bin' },
    ],
    exclude: [],
    scan: { codeKeys: [], vocabulary: [] },
    requireSchemas: true,
    budget: { initialLoadGzipBytes: 100_000 },
  });
  const check = (files: ProcessedFile[], config = STRICT) => buildManifest(files, new Set(), '2026-06-30', config).summary;
  const swapFile = (file: ProcessedFile) => SOUND.map((entry) => (entry.path === file.path ? file : entry));

  it('reads every file with its schema and every table through its description', () => {
    const summary = check(SOUND);
    expect(summary.schemas).toEqual({ checked: 5, unchecked: [], problems: [] });
    expect(summary.gates.every((gate) => gate.pass)).toBe(true);
  });

  it('fails a file that its schema refuses, and says where', () => {
    const summary = check(swapFile(json('institutions/hc-seeds.json', hcMeta({ count: 'two' }))));
    expect(summary.schemas.problems).toEqual([{ path: 'institutions/hc-seeds.json', problem: expect.stringMatching(/^count: /) }]);
    expect(summary.gates.find((gate) => gate.label === 'Shipped files that do not match their schema')).toMatchObject({ value: '1', pass: false });
    expect(check(swapFile(json('geo/map.json', { arcs: [] }))).schemas.problems).toEqual([{ path: 'geo/map.json', problem: 'not a TopoJSON topology' }]);
  });

  it('fails a table that is short of its description: rows, a column, or a column of another type', () => {
    const problems = (table: ProcessedFile) => check(swapFile(table)).schemas.problems.map((entry) => entry.problem);
    expect(problems(hcTable([{ name: 'source', type: 'u8' }, { name: 'parentAssets', type: 'f64' }], 3))).toEqual(['institutions/hc-seeds.bin: 3 rows, described as 2']);
    expect(problems(hcTable([{ name: 'source', type: 'u8' }]))).toEqual(['institutions/hc-seeds.bin: no column parentAssets']);
    expect(problems(hcTable([{ name: 'source', type: 'u8' }, { name: 'parentAssets', type: 'f32' }]))).toEqual(['institutions/hc-seeds.bin: column parentAssets is f32, described as f64']);
    const whole = hcTable([{ name: 'source', type: 'u8' }, { name: 'parentAssets', type: 'f64' }]);
    expect(problems({ path: whole.path, content: whole.content.slice(0, whole.content.length - 4) })).toEqual(['institutions/hc-seeds.bin: not a readable table (Column parentAssets is truncated)']);
    expect(check(swapFile({ path: 'institutions/branches.bin', content: encodeColumns(1, [{ name: 'inst', type: 'u16', values: [1] }]) })).schemas.problems[0]?.problem).toMatch(/no column county, x, y/);
  });

  it('fails a description whose table does not ship', () => {
    const config = { ...STRICT, ship: STRICT.ship.slice(0, 4), exclude: [{ path: 'institutions/hc-seeds.bin', reason: 'Left out' }] };
    expect(check(SOUND, config).schemas.problems).toEqual([{ path: 'institutions/hc-seeds.json', problem: 'institutions/hc-seeds.bin: the table it describes is not among the shipped files' }]);
  });

  it('stops for a shipped file that no schema covers, when the config asks for that', () => {
    const loose = { ...STRICT, ship: STRICT.ship.map((entry) => (entry.path === 'geo/map.json' ? { ...entry, schema: undefined } : entry)) };
    const gate = (config: ShippingConfig) => check(SOUND, config).gates.find((entry) => entry.label === 'Shipped files that no schema covers');
    expect(check(SOUND, loose).schemas.unchecked).toEqual(['geo/map.json']);
    expect(gate(loose)).toMatchObject({ value: '1', pass: false });
    expect(gate({ ...loose, requireSchemas: false })).toMatchObject({ value: '1', pass: true });
  });
});

describe('real-name scan', () => {
  it('reads every string of a JSON file except code properties, and the header of a column table', () => {
    const codeKeys = new Set(['charter']);
    expect(assetStrings(json('a.json', { banks: [{ name: 'Alderbrook Bank', charter: 'FNC', tags: ['x', { deep: 'y' }] }], count: 3 }), codeKeys)).toEqual(['Alderbrook Bank', 'x', 'y']);
    expect(assetStrings(table('a.bin', ['cash', 'loans']), codeKeys)).toEqual(['cash', 'f64', 'loans', 'f64']);
    expect(() => assetStrings({ path: 'a.bin', content: new Uint8Array(16) }, codeKeys)).toThrow(/cannot be scanned for names.*numericOnly/);
  });

  it('passes clean assets and counts what it compared', () => {
    const { scan, gates } = buildManifest(FILES, REAL, '2026-06-30', CONFIG).summary;
    expect(scan).toEqual({ files: 4, notScanned: ['geo/pairs.bin'], exempt: [], vocabulary: [], strings: 5, realNames: 2, hits: [] });
    expect(gates[0]).toMatchObject({ label: 'Real institution names in shipped assets', value: '0', pass: true });
  });

  it('finds a real name in any form, anywhere in a shipped file', () => {
    const leaky = replace(json('institutions/banks.json', { banks: [{ id: 0, name: 'Alderbrook Bank', note: { formerly: 'THE FIRST REAL BANK NATIONAL ASSOCIATION' } }] }));
    const { scan, gates } = buildManifest(leaky, REAL, '2026-06-30', CONFIG).summary;
    expect(scan.hits).toEqual([{ path: 'institutions/banks.json', text: 'THE FIRST REAL BANK NATIONAL ASSOCIATION' }]);
    expect(gates[0]).toMatchObject({ value: '1', pass: false });
    expect(buildManifest(replace(table('institutions/seeds.bin', ['cash', 'fnc'])), REAL, '2026-06-30', CONFIG).summary.scan.hits).toEqual([{ path: 'institutions/seeds.bin', text: 'fnc' }]);
  });

  it('leaves out the properties a file exempts, in that file only', () => {
    const real = new Set([...REAL, normalizeName('Lee County')]);
    const withPlaces = [...FILES.slice(0, 2), json('institutions/banks.json', { banks: [{ name: 'Alderbrook Bank', home: { name: 'Lee County' } }] }), ...FILES.slice(3)];
    expect(buildManifest(withPlaces, real, '2026-06-30', CONFIG).summary.scan.hits).toEqual([{ path: 'institutions/banks.json', text: 'Lee County' }]);
    const places = FILES.map((file) => (file.path === 'geo/map.json' ? json('geo/map.json', { counties: [{ name: 'Lee County', note: 'Lee County' }] }) : file));
    const exempting = { ...CONFIG, ship: CONFIG.ship.map((entry) => (entry.path === 'geo/map.json' ? { ...entry, exemptKeys: ['name'], exemptReason: 'Place names' } : entry)) };
    const { scan } = buildManifest(places, real, '2026-06-30', exempting).summary;
    expect(scan.hits).toEqual([{ path: 'geo/map.json', text: 'Lee County' }]);
    expect(scan.exempt).toEqual([{ path: 'geo/map.json', keys: ['name'], reason: 'Place names' }]);
    expect(shippingConfigSchema.safeParse({ ...CONFIG, ship: [{ path: 'geo/map.json', exemptKeys: ['name'] }] }).success).toBe(false);
  });

  it('excuses a schema word only in its exact spelling', () => {
    const real = new Set([...REAL, 'TRUST']);
    const files = replace(json('institutions/banks.json', { columns: ['trust', 'cash'], banks: [{ name: 'Trust' }] }));
    const { scan } = buildManifest(files, real, '2026-06-30', { ...CONFIG, scan: { codeKeys: [], vocabulary: ['trust'] } }).summary;
    expect(scan.vocabulary).toEqual([{ word: 'trust', count: 1 }]);
    expect(scan.hits).toEqual([{ path: 'institutions/banks.json', text: 'Trust' }]);
  });

  it('checks a code property once it is no longer exempt', () => {
    const strict = buildManifest(FILES, REAL, '2026-06-30', { ...CONFIG, scan: { codeKeys: [], vocabulary: [] } });
    expect(strict.summary.scan.hits).toEqual([{ path: 'institutions/banks.json', text: 'FNC' }]);
  });
});

describe('shipping', () => {
  const roots: string[] = [];
  afterAll(async () => {
    for (const root of roots) await rm(root, { recursive: true, force: true });
  });
  async function workspace(files: readonly ProcessedFile[]): Promise<{ processed: string; app: string }> {
    const root = await mkdtemp(path.join(os.tmpdir(), 'denovo-ship-'));
    roots.push(root);
    for (const file of files) {
      const target = path.join(root, 'processed', file.path);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.content);
    }
    return { processed: path.join(root, 'processed'), app: path.join(root, 'app', 'data') };
  }
  const tree = async (dir: string, prefix = ''): Promise<string[]> => {
    const out: string[] = [];
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.isDirectory()) out.push(...(await tree(path.join(dir, entry.name), `${prefix}${entry.name}/`)));
      else out.push(`${prefix}${entry.name}`);
    }
    return out;
  };

  it('copies the shipped files and the manifest to the version folder and points current.json at it', async () => {
    const { processed, app } = await workspace(FILES);
    const { assets } = await runShippingStage(processed, app, REAL, CONFIG);
    const version = assets.manifest.dataVersion;
    expect(await tree(app)).toEqual(
      [`${version}/geo/map.json`, `${version}/geo/map.mobile.json`, `${version}/geo/pairs.bin`, `${version}/institutions/banks.json`, `${version}/institutions/seeds.bin`, `${version}/manifest.json`, 'current.json'].sort(),
    );
    expect(currentDataSchema.parse(JSON.parse(await readFile(path.join(app, 'current.json'), 'utf8')))).toEqual({ schemaVersion: 1, dataVersion: version, manifest: `${version}/manifest.json` });
    const shippedManifest = await readFile(path.join(app, version, 'manifest.json'), 'utf8');
    expect(JSON.parse(shippedManifest)).toEqual(assets.manifest);
    expect(await readFile(path.join(processed, 'manifest.json'), 'utf8')).toBe(shippedManifest);
    expect(new Uint8Array(await readFile(path.join(app, version, 'institutions', 'seeds.bin')))).toEqual(FILES[3]?.content);
    expect(await readFile(path.join(processed, 'reports', 'assets.html'), 'utf8')).toContain(version);
  });

  it('is repeatable, and replaces the version folder of an earlier build', async () => {
    const { processed, app } = await workspace(FILES);
    const first = await runShippingStage(processed, app, REAL, CONFIG);
    const again = await runShippingStage(processed, app, REAL, CONFIG);
    expect(again.assets.manifest).toEqual(first.assets.manifest);
    expect(again.removed).toEqual([]);
    await mkdir(path.join(app, 'notes'));
    await writeFile(path.join(processed, 'geo', 'map.mobile.json'), '{"arcs":[[9,9]]}');
    const next = await runShippingStage(processed, app, REAL, CONFIG);
    expect(next.removed).toEqual([first.assets.manifest.dataVersion]);
    expect((await readdir(app)).sort()).toEqual([next.assets.manifest.dataVersion, 'current.json', 'notes'].sort());
  });

  it('copies nothing when a real name would ship, and writes the report that names it', async () => {
    const { processed, app } = await workspace(replace(json('institutions/banks.json', { banks: [{ name: 'First Real Bank' }] })));
    await expect(runShippingStage(processed, app, REAL, CONFIG)).rejects.toThrow(/nothing was copied to the app[^]*Real institution names in shipped assets: 1/);
    await expect(readdir(app)).rejects.toThrow(/ENOENT/);
    const report = await readFile(path.join(processed, 'reports', 'assets.html'), 'utf8');
    expect(report).toContain('<td>institutions/banks.json</td><td>First Real Bank</td>');
    expect(report).toContain('FAIL');
  });
});

describe('shipping config and report', () => {
  it('parses the real config, which excludes private files, reports and the backtest inputs', async () => {
    const config = await loadShippingConfig();
    // The backtest folder is written by `pnpm data:backtest`: left unlisted, a build run after it stops at this stage.
    expect(config.exclude.map((rule) => rule.path)).toEqual(expect.arrayContaining(['private/', 'reports/', 'backtest/']));
    expect(config.ship.filter((entry) => entry.variant !== 'all').map((entry) => entry.variant).sort()).toEqual(['desktop', 'mobile']);
    expect(config.ship.some((entry) => entry.path.startsWith('private/') || entry.path.startsWith('reports/'))).toBe(false);
  });

  it('rejects a path that climbs out of the folder', () => {
    expect(shippingConfigSchema.safeParse({ ...CONFIG, ship: [{ path: '../secrets.json' }] }).success).toBe(false);
  });

  it('shows sizes, the scan and what is kept back', () => {
    const html = renderShippingReport(buildManifest(FILES, REAL, '2026-06-30', CONFIG).summary);
    expect(html).toContain('No real name found.');
    expect(html).toContain('<td>private/id-crosswalk.json</td>');
    expect(html).toContain('narrow screens only');
    expect(html).not.toContain('First Real Bank');
    expect(html).not.toContain('FAIL');
  });
});

describe('the name generator that ships', () => {
  const bank: NameBank = { schemaVersion: 1, stems: ['Alder', 'Real'], qualifiers: ['First'], forms: { bank: ['{stem} Bank', '{qualifier} {stem} Bank'], savingsBank: ['{stem} Savings Bank'], holdingCompany: ['{stem} Bancorp'], creditUnion: ['{stem} Credit Union'] } };
  const file = json(NAME_BANK_PATH, bank);
  const config: ShippingConfig = { ...CONFIG, ship: [...CONFIG.ship, { path: NAME_BANK_PATH, variant: 'all', numericOnly: false, exemptKeys: ['stems', 'qualifiers', 'forms'] }] };

  it('blocks, by hash, the real names it could assemble, and nothing else', () => {
    const guarded = JSON.parse(new TextDecoder().decode(guardNameBank(file.content, REAL))) as NameBank;
    // "First Real Bank" is a real bank once its legal ending is set aside.
    expect(guarded.blocked).toEqual([nameHash('First Real Bank')]);
    expect(JSON.stringify(guarded)).not.toContain('First Real Bank');
    const made = new Set(Array.from({ length: 400 }, (_, seed) => generateName('bank', seed, guarded, () => false)));
    expect(made.has('First Real Bank')).toBe(false);
    expect(made.has('First Alder Bank')).toBe(true);
    // Guarding again changes nothing, and a bank with nothing to block is left as it is.
    const again = guardNameBank(guardNameBank(file.content, REAL), REAL);
    expect(JSON.parse(new TextDecoder().decode(again))).toEqual(guarded);
    expect(guardNameBank(file.content, new Set())).toBe(file.content);
  });

  it('does not ship until every such name is blocked', () => {
    const gate = (content: Uint8Array) => buildManifest([...FILES, { path: NAME_BANK_PATH, content }], REAL, '2026-06-30', config).summary.gates.find((g) => g.label.startsWith('Real names the shipped name generator'));
    expect(gate(file.content)).toMatchObject({ value: '1', pass: false });
    expect(gate(guardNameBank(file.content, REAL))).toMatchObject({ value: '0', pass: true });
    expect(assemblableNames(bank)).toHaveLength(2 + 2 + 2 + 2 + 2);
  });
});
