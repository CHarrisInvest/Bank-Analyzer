/**
 * Asset manifest and shipping (02_data_pipeline.md §1, §8): decide which files of data/processed
 * ship, scan every one of them for real institution names, weigh them against the initial-load
 * budget, write `manifest.json`, and copy the assets to the web app's
 * `public/data/<dataVersion>/`. Nothing is copied unless every check passes.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { assemblableNames, gameConfig, nameBankSchema, nameHash } from '@denovo/config';
import { assetManifestSchema, currentDataSchema, type AssetEntry, type AssetManifest, type AssetVariant, type CurrentData } from '@denovo/data-schema';
import type { Gate } from '../deposits/build';
import { normalizeName } from '../institutions/names';
import type { ShippingConfig } from './config';
import { renderShippingReport } from './report';
import { checkAsset } from './validate';

export interface ProcessedFile {
  /** Relative to data/processed, with forward slashes. */
  path: string;
  content: Uint8Array;
}

export interface ShippingSummary {
  dataVersion: string;
  assets: AssetEntry[];
  excluded: { path: string; bytes: number; reason: string }[];
  /** Gzipped bytes a client downloads before the first screen. */
  initialLoad: { desktop: number; mobile: number; limit: number };
  scan: {
    files: number;
    notScanned: string[];
    /** Properties left out of the scan, by file. */
    exempt: { path: string; keys: string[]; reason: string }[];
    /** Schema words excused although an institution bears the same name, with how often each was met. */
    vocabulary: { word: string; count: number }[];
    strings: number;
    realNames: number;
    hits: { path: string; text: string }[];
  };
  /** The check of each shipped file against its schema. */
  schemas: {
    /** Files read with a schema, and tables compared with their description. */
    checked: number;
    /** Shipped files that no schema covers. */
    unchecked: string[];
    problems: { path: string; problem: string }[];
  };
  gates: Gate[];
}

export interface ShippingAssets {
  manifest: AssetManifest;
  /** The files that ship, in manifest order. */
  shipped: ProcessedFile[];
  summary: ShippingSummary;
}

const COLUMN_TABLE_MAGIC = [0x44, 0x4e, 0x56, 0x43];
/** The word lists the game makes new names from. */
export const NAME_BANK_PATH = 'names/name-bank.json';

/** Hashes of the names a name bank can assemble that are a real institution's name. */
function realAssemblable(content: Uint8Array, realNames: ReadonlySet<string>): { blocked: Set<number>; real: number[] } {
  const bank = nameBankSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(content)));
  const real = assemblableNames(bank)
    .filter((name) => realNames.has(normalizeName(name)))
    .map(nameHash);
  return { blocked: new Set(bank.blocked ?? []), real };
}

/**
 * The name bank with every real name it could assemble put on its blocked list, as hashes: the
 * game makes names in the browser, where it has no list of real names to check them against.
 * Returns the same bytes when nothing needs blocking.
 */
export function guardNameBank(content: Uint8Array, realNames: ReadonlySet<string>): Uint8Array {
  const { blocked, real } = realAssemblable(content, realNames);
  const wanted = [...new Set(real)].sort((a, b) => a - b);
  if (wanted.length === blocked.size && wanted.every((hash) => blocked.has(hash))) return content;
  const bank = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(content)) as Record<string, unknown>;
  if (wanted.length > 0) bank.blocked = wanted;
  else delete bank.blocked;
  return new TextEncoder().encode(JSON.stringify(bank));
}
const megabytes = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

/**
 * Every piece of text an asset holds. JSON: all string values except those of `codeKeys`
 * properties. Column tables: the header (column names). Throws for a file it cannot read.
 */
export function assetStrings(file: ProcessedFile, codeKeys: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) for (const item of node) walk(item);
    else if (node !== null && typeof node === 'object') {
      for (const [property, item] of Object.entries(node)) if (!codeKeys.has(property)) walk(item);
    }
  };
  const text = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (file.path.endsWith('.json')) {
    walk(JSON.parse(text(file.content)));
    return out;
  }
  const { content } = file;
  if (content.length >= 8 && COLUMN_TABLE_MAGIC.every((byte, i) => content[i] === byte)) {
    const headerLength = new DataView(content.buffer, content.byteOffset, content.byteLength).getUint32(4, true);
    walk(JSON.parse(text(content.subarray(8, 8 + headerLength))));
    return out;
  }
  throw new Error(`${file.path}: not JSON and not a column table, so it cannot be scanned for names. If it holds numbers only, mark it numericOnly in config/shipping.json`);
}

/** `files` is everything under data/processed. `realNames` are normalized (see normalizeName). */
export function buildManifest(files: readonly ProcessedFile[], realNames: ReadonlySet<string>, asOf: string, config: ShippingConfig): ShippingAssets {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const shipPaths = new Set(config.ship.map((entry) => entry.path));
  if (shipPaths.size !== config.ship.length) throw new Error('config/shipping.json: a file is listed to ship twice');
  const excludedBy = (file: string) => config.exclude.find((rule) => (rule.path.endsWith('/') ? file.startsWith(rule.path) : file === rule.path));
  for (const entry of config.ship) {
    const rule = excludedBy(entry.path);
    if (rule) throw new Error(`config/shipping.json: ${entry.path} is listed to ship and also excluded by ${rule.path}`);
  }
  const absent = config.ship.filter((entry) => !byPath.has(entry.path)).map((entry) => entry.path);
  if (absent.length > 0) throw new Error(`Assets listed in config/shipping.json were not built:\n  ${absent.join('\n  ')}`);

  const excluded: ShippingSummary['excluded'] = [];
  const unclassified: string[] = [];
  for (const file of files) {
    if (shipPaths.has(file.path)) continue;
    const rule = excludedBy(file.path);
    if (rule) excluded.push({ path: file.path, bytes: file.content.length, reason: rule.reason });
    else unclassified.push(file.path);
  }
  if (unclassified.length > 0) {
    throw new Error(`Files in data/processed that config/shipping.json neither ships nor excludes:\n  ${unclassified.sort().join('\n  ')}`);
  }

  const vocabulary = new Map(config.scan.vocabulary.map((word) => [word, 0]));
  const shipped: ProcessedFile[] = [];
  const assets: AssetEntry[] = [];
  const hits: ShippingSummary['scan']['hits'] = [];
  const notScanned: string[] = [];
  let strings = 0;
  for (const entry of config.ship) {
    const file = byPath.get(entry.path);
    if (!file) continue;
    shipped.push(file);
    assets.push({
      path: file.path,
      bytes: file.content.length,
      gzipBytes: gzipSync(file.content, { level: 9 }).length,
      sha256: createHash('sha256').update(file.content).digest('hex'),
      variant: entry.variant,
    });
    if (entry.numericOnly) {
      notScanned.push(file.path);
      continue;
    }
    for (const text of assetStrings(file, new Set([...config.scan.codeKeys, ...entry.exemptKeys]))) {
      strings += 1;
      if (!realNames.has(normalizeName(text))) continue;
      const excused = vocabulary.get(text);
      if (excused === undefined) hits.push({ path: file.path, text });
      else vocabulary.set(text, excused + 1);
    }
  }

  // Every file must be what the game expects to read.
  const shippedContent = new Map(shipped.map((file) => [file.path, file.content]));
  const covered = new Set<string>();
  const schemaProblems: ShippingSummary['schemas']['problems'] = [];
  for (const entry of config.ship) {
    const content = shippedContent.get(entry.path);
    if (!entry.schema || !content) continue;
    const folder = entry.path.includes('/') ? entry.path.slice(0, entry.path.lastIndexOf('/') + 1) : '';
    const check = checkAsset(entry.schema, entry.path, content, (name) => shippedContent.get(`${folder}${name}`));
    covered.add(entry.path);
    for (const table of check.covers) covered.add(table);
    for (const problem of check.problems) schemaProblems.push({ path: entry.path, problem });
  }
  const unchecked = shipped.map((file) => file.path).filter((file) => !covered.has(file));

  // Names the game can make up later must not be real ones either.
  const nameBankFile = shipped.find((file) => file.path === NAME_BANK_PATH);
  const unguarded = nameBankFile ? (({ blocked, real }) => real.filter((hash) => !blocked.has(hash)).length)(realAssemblable(nameBankFile.content, realNames)) : 0;

  const digest = createHash('sha256');
  for (const asset of [...assets].sort((a, b) => (a.path < b.path ? -1 : 1))) digest.update(`${asset.path}\n${asset.sha256}\n${asset.variant}\n`);
  const manifest = assetManifestSchema.parse({ schemaVersion: 1, dataVersion: `${asOf}-${digest.digest('hex').slice(0, 10)}`, assets } satisfies AssetManifest);

  const load = (variant: AssetVariant) => assets.filter((asset) => asset.variant === 'all' || asset.variant === variant).reduce((total, asset) => total + asset.gzipBytes, 0);
  const limit = config.budget.initialLoadGzipBytes;
  const initialLoad = { desktop: load('desktop'), mobile: load('mobile'), limit };
  const gates: Gate[] = [
    { label: 'Real institution names in shipped assets', value: String(hits.length), limit: 'none', pass: hits.length === 0 },
    { label: 'Real names the shipped name generator could still assemble', value: String(unguarded), limit: 'none', pass: unguarded === 0 },
    { label: 'Initial load on a wide screen, gzipped', value: megabytes(initialLoad.desktop), limit: `at most ${megabytes(limit)}`, pass: initialLoad.desktop <= limit },
    { label: 'Initial load on a narrow screen, gzipped', value: megabytes(initialLoad.mobile), limit: `at most ${megabytes(limit)}`, pass: initialLoad.mobile <= limit },
    { label: 'Shipped files that do not match their schema', value: String(new Set(schemaProblems.map((entry) => entry.path)).size), limit: 'none', pass: schemaProblems.length === 0 },
    { label: 'Shipped files that no schema covers', value: String(unchecked.length), limit: config.requireSchemas ? 'none' : 'reported only', pass: !config.requireSchemas || unchecked.length === 0 },
  ];
  return {
    manifest,
    shipped,
    summary: {
      dataVersion: manifest.dataVersion,
      assets,
      excluded: excluded.sort((a, b) => (a.path < b.path ? -1 : 1)),
      initialLoad,
      scan: {
        files: shipped.length - notScanned.length,
        notScanned,
        exempt: config.ship.flatMap((entry) => (entry.exemptKeys.length > 0 ? [{ path: entry.path, keys: entry.exemptKeys, reason: entry.exemptReason ?? '' }] : [])),
        vocabulary: [...vocabulary].map(([word, count]) => ({ word, count })),
        strings,
        realNames: realNames.size,
        hits,
      },
      schemas: { checked: covered.size, unchecked, problems: schemaProblems },
      gates,
    },
  };
}

async function listFiles(root: string, dir = ''): Promise<string[]> {
  const out: string[] = [];
  for (const entry of (await readdir(path.join(root, dir), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const relative = dir === '' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await listFiles(root, relative)));
    else if (entry.isFile()) out.push(relative);
  }
  return out;
}

const VERSION_DIR = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{10}$/;

/**
 * Read data/processed, build the manifest, write it and the report, apply the gates, then copy
 * the assets to `<appDataDir>/<dataVersion>/`, point `current.json` at them and remove the
 * version folders of earlier builds.
 */
export async function runShippingStage(
  processedDir: string,
  appDataDir: string,
  realNames: ReadonlySet<string>,
  config: ShippingConfig,
): Promise<{ assets: ShippingAssets; files: string[]; removed: string[] }> {
  const reportFile = path.join(processedDir, 'reports', 'assets.html');
  const files: ProcessedFile[] = [];
  for (const relative of await listFiles(processedDir)) files.push({ path: relative, content: await readFile(path.join(processedDir, relative)) });
  const nameBankFile = files.find((file) => file.path === NAME_BANK_PATH);
  if (nameBankFile) {
    const guarded = guardNameBank(nameBankFile.content, realNames);
    if (guarded !== nameBankFile.content) {
      nameBankFile.content = guarded;
      await writeFile(path.join(processedDir, NAME_BANK_PATH), guarded);
    }
  }
  const assets = buildManifest(files, realNames, gameConfig.dataAsOf, config);
  const manifestJson = JSON.stringify(assets.manifest);
  await mkdir(path.dirname(reportFile), { recursive: true });
  await writeFile(path.join(processedDir, 'manifest.json'), manifestJson);
  await writeFile(reportFile, renderShippingReport(assets.summary));
  const failed = assets.summary.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) {
    throw new Error(
      `Shipping checks failed, nothing was copied to the app (see reports/assets.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`,
    );
  }

  const { dataVersion } = assets.manifest;
  const versionDir = path.join(appDataDir, dataVersion);
  await rm(versionDir, { recursive: true, force: true });
  for (const file of assets.shipped) {
    const target = path.join(versionDir, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content);
  }
  await writeFile(path.join(versionDir, 'manifest.json'), manifestJson);
  const current: CurrentData = currentDataSchema.parse({ schemaVersion: 1, dataVersion, manifest: `${dataVersion}/manifest.json` });
  await writeFile(path.join(appDataDir, 'current.json'), JSON.stringify(current));
  const removed: string[] = [];
  for (const entry of await readdir(appDataDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === dataVersion || !VERSION_DIR.test(entry.name)) continue;
    await rm(path.join(appDataDir, entry.name), { recursive: true, force: true });
    removed.push(entry.name);
  }
  return { assets, files: [path.join(processedDir, 'manifest.json'), reportFile, versionDir, path.join(appDataDir, 'current.json')], removed };
}
