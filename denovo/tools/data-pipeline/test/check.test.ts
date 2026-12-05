import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkInventory, formatReport } from '../src/raw/check';
import { RAW_INVENTORY, type RawItem } from '../src/raw/inventory';

/** Smallest valid zip holding empty stored entries with the given names. */
function makeZip(names: readonly string[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const name of names) {
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, end]);
}

const ITEMS: readonly RawItem[] = [
  {
    id: 1,
    title: 'plain or zipped csv',
    status: 'R',
    neededByPhase: 0,
    rules: [
      {
        label: 'branches',
        level: 'required',
        anyOf: [
          { dir: 'sod', pattern: /^branches\.csv$/i },
          { dir: 'sod', pattern: /^branches\.zip$/i, zipEntries: [/branches\.csv$/i] },
        ],
      },
    ],
  },
  {
    id: 2,
    title: 'history with a preferred tail',
    status: 'R',
    neededByPhase: 0,
    rules: [
      { label: 'latest', level: 'required', anyOf: [{ dir: 'hist', pattern: /^2026\.zip$/ }] },
      { label: 'older', level: 'preferred', anyOf: [{ dir: 'hist', pattern: /^2021\.zip$/ }] },
    ],
  },
  {
    id: 3,
    title: 'needed in phase 2',
    status: 'R+',
    neededByPhase: 2,
    rules: [{ label: 'later', level: 'required', anyOf: [{ dir: 'later', pattern: /^x\.csv$/ }] }],
  },
  {
    id: 4,
    title: 'optional',
    status: 'O',
    rules: [{ label: 'nice to have', level: 'preferred', anyOf: [{ dir: 'opt', pattern: /\.csv$/ }] }],
  },
];

describe('checkInventory', () => {
  let dir: string;
  const put = async (relative: string, content: string | Buffer = '') => {
    const target = path.join(dir, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  };

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'denovo-raw-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('reports everything missing in an empty folder and blocks only on items needed now', async () => {
    const report = await checkInventory(dir, ITEMS, 0);
    expect(report.items.map((r) => r.state)).toEqual(['missing', 'missing', 'missing', 'absent']);
    expect(report.blocking.map((r) => r.item.id)).toEqual([1, 2]);
    expect(report.neededLater.map((r) => r.item.id)).toEqual([3]);
    expect(formatReport(report)).toContain('FAIL: required for Phase 0 but missing: #1, #2');
  });

  it('gates later-phase items once that phase is reached', async () => {
    const report = await checkInventory(dir, ITEMS, 2);
    expect(report.blocking.map((r) => r.item.id)).toEqual([1, 2, 3]);
  });

  it('accepts a plain file, and passes with only a preferred file absent', async () => {
    await put('sod/branches.csv', 'a,b');
    await put('hist/2026.zip');
    const report = await checkInventory(dir, ITEMS, 0);
    expect(report.items.map((r) => r.state)).toEqual(['ok', 'partial', 'missing', 'absent']);
    expect(report.blocking).toEqual([]);
    expect(formatReport(report)).toContain('PASS');
  });

  it('accepts a zip only when it holds the expected entry', async () => {
    await put('sod/branches.zip', makeZip(['readme.txt']));
    let report = await checkInventory(dir, ITEMS, 0);
    expect(report.items[0]?.state).toBe('missing');
    expect(report.items[0]?.rules[0]?.problems.join(' ')).toContain('zip has no entry matching');

    await put('sod/branches.zip', makeZip(['folder/branches.csv']));
    report = await checkInventory(dir, ITEMS, 0);
    expect(report.items[0]?.state).toBe('ok');
    expect(report.items[0]?.rules[0]?.file).toBe('sod/branches.zip');
  });

  it('reports a corrupt zip as a problem instead of throwing', async () => {
    await put('sod/branches.zip', 'not a zip');
    const report = await checkInventory(dir, ITEMS, 0);
    expect(report.items[0]?.state).toBe('missing');
    expect(report.items[0]?.rules[0]?.problems.join(' ')).toContain('not a readable zip');
  });
});

describe('RAW_INVENTORY', () => {
  it('covers spec items #1-#40 exactly once, in order', () => {
    expect(RAW_INVENTORY.map((i) => i.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it('matches the Phase 0 minimum list in REQUIRED_DATA_FILES.md §10', () => {
    const phase0 = RAW_INVENTORY.filter((i) => i.neededByPhase === 0).map((i) => i.id);
    expect(phase0).toEqual([1, 2, 3, 6, 7, 8, 9, 11, 13, 17, 18, 19, 22, 23, 24, 26, 27, 28, 29, 30, 31, 32, 33, 37, 38]);
    const later = RAW_INVENTORY.filter((i) => i.status === 'R+').map((i) => [i.id, i.neededByPhase]);
    expect(later).toEqual([[20, 4], [34, 2], [39, 1]]);
  });

  it('gives every required item at least one required rule and optional items none', () => {
    for (const item of RAW_INVENTORY) {
      const required = item.rules.filter((r) => r.level === 'required').length;
      if (item.status === 'O') expect(required, `#${item.id}`).toBe(0);
      else expect(required, `#${item.id}`).toBeGreaterThan(0);
    }
  });
});
