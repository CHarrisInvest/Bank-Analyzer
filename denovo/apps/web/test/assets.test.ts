import { describe, expect, it } from 'vitest';
import { DataError, loadGameData, nameProblem, normalizeName, suggestNames, type Fetcher } from '../src/data/assets';
import { buildFixtureData, FIXTURE_VERSION, fixtureBankName, type FixtureFile } from './fixture-data';

function fetcherOf(files: Map<string, FixtureFile>, requested: string[] = []): Fetcher {
  return async (path) => {
    requested.push(path);
    const file = files.get(path);
    if (!file) return new Response('<!doctype html><title>Not found</title>', { status: 404, headers: { 'content-type': 'text/html' } });
    return new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } });
  };
}

const failure = async (run: Promise<unknown>): Promise<DataError> => {
  try {
    await run;
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('expected the load to fail');
};

describe('loading the new-game data', () => {
  it('reads counties, states, names and rates from the shipped layout', async () => {
    const requested: string[] = [];
    const data = await loadGameData(fetcherOf(buildFixtureData(), requested));
    expect(data.dataVersion).toBe(FIXTURE_VERSION);
    expect(data.asOf).toBe('2026-06-30');
    expect(data.states).toEqual([
      { abbr: 'AR', name: 'Arkansas' },
      { abbr: 'CA', name: 'California' },
      { abbr: 'TX', name: 'Texas' },
    ]);
    expect(data.counties).toHaveLength(12);
    expect(data.counties[2]).toMatchObject({ idx: 2, name: 'Cedar County', state: 'AR', stateName: 'Arkansas', deposits: 14_200_000_000, population: 401_000, households: 158_000, banksBased: 1 });
    expect(data.counties[2]?.creditUnionDeposits).toBeCloseTo(14_200_000_000 * 0.13, 0);
    expect(data.counties[2]?.populationGrowth).toBeCloseTo(0.011, 6);
    expect(data.macro.values.primeRate?.value).toBe(0.0675);
    expect(requested[0]).toBe('current.json');
    // Only files inside the data set are asked for.
    expect(requested.slice(1).every((path) => path.startsWith(`${FIXTURE_VERSION}/`))).toBe(true);
  });

  it('names the file when one is missing', async () => {
    const files = buildFixtureData();
    files.delete(`${FIXTURE_VERSION}/institutions/banks.json`);
    const error = await failure(loadGameData(fetcherOf(files)));
    expect(error.reason).toBe('missing');
    expect(error.path).toBe(`${FIXTURE_VERSION}/institutions/banks.json`);
    const none = await failure(loadGameData(fetcherOf(new Map())));
    expect(none).toMatchObject({ reason: 'missing', path: 'current.json' });
    const offline = await failure(loadGameData(() => Promise.reject(new TypeError('offline'))));
    expect(offline).toMatchObject({ reason: 'missing', path: 'current.json' });
  });

  it('refuses a file with the wrong layout', async () => {
    const files = buildFixtureData();
    files.set(`${FIXTURE_VERSION}/geo/states.json`, { body: new TextEncoder().encode('{"schemaVersion":1,"states":[{"abbr":"AR"}]}'), contentType: 'application/json' });
    expect(await failure(loadGameData(fetcherOf(files)))).toMatchObject({ reason: 'invalid', path: `${FIXTURE_VERSION}/geo/states.json` });
    const broken = buildFixtureData();
    broken.set(`${FIXTURE_VERSION}/markets/deposit-tam.bin`, { body: new Uint8Array([1, 2, 3]), contentType: 'application/octet-stream' });
    expect(await failure(loadGameData(fetcherOf(broken)))).toMatchObject({ reason: 'invalid', path: `${FIXTURE_VERSION}/markets/deposit-tam.bin` });
  });
});

describe('bank names', () => {
  it('compares names without case, spacing or punctuation', () => {
    expect(normalizeName('  First  Bank & Trust ')).toBe('first bank and trust');
    expect(normalizeName('First Bank and Trust.')).toBe('first bank and trust');
  });

  it('refuses a name another institution uses, and badly formed names', async () => {
    const data = await loadGameData(fetcherOf(buildFixtureData()));
    const used = fixtureBankName();
    expect(nameProblem(data, used)).toMatch(/already uses this name/);
    expect(nameProblem(data, used.toUpperCase())).toMatch(/already uses this name/);
    expect(nameProblem(data, '  ')).toMatch(/Enter a name/);
    expect(nameProblem(data, 'AB')).toMatch(/at least three/);
    expect(nameProblem(data, 'x'.repeat(61))).toMatch(/60 characters/);
    expect(nameProblem(data, 'Bank <script>')).toMatch(/letters, numbers/);
    expect(nameProblem(data, "Miller's Crossing Bank & Trust Co.")).toBeNull();
  });

  it('suggests free names, the same ones for the same seed', async () => {
    const data = await loadGameData(fetcherOf(buildFixtureData()));
    const names = suggestNames(data, 42, 4);
    expect(names).toHaveLength(4);
    expect(new Set(names).size).toBe(4);
    for (const name of names) expect(nameProblem(data, name)).toBeNull();
    expect(suggestNames(data, 42, 4)).toEqual(names);
    expect(suggestNames(data, 43, 4)).not.toEqual(names);
  });
});
