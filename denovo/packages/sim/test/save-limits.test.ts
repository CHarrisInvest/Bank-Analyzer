import { bankConfig, savesConfig } from '@denovo/config';
import { unzlibSync, Zlib, zlibSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { createEngine, joined, money, SaveError } from '../src/index';
import { inflateWithin } from '../src/save/deflate';
import { macroFixture } from './macro-fixture';

/** What a file may take before it is refused (the review of Phase 9, finding 4.5). */
const engine = createEngine(bankConfig, { checkInvariants: true, assets: { macro: macroFixture() } });
const file = engine.save(engine.newGame({
  seed: 'OAK-7', bankName: 'Kestrel Bank', homeState: 'AR', countyDeposits: 3_000_000_000,
  commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000),
}));
const { limits } = savesConfig, was = { ...limits };
afterEach(() => { Object.assign(limits, was); });
const refusal = (bytes: Uint8Array) => {
  try {
    engine.load(bytes);
  } catch (error) {
    return error instanceof SaveError ? error.code : error;
  }
  return null;
};
const headerEnd = (bytes: Uint8Array) => 9 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(5, true);
/** A sound header, over a body of nothing as long as is asked. */
function bomb(size: number): Uint8Array {
  const parts: Uint8Array[] = [file.slice(0, headerEnd(file))], piece = new Uint8Array(1_000_000);
  const stream = new Zlib({ level: 6 }, (part) => parts.push(part));
  for (let at = 0; at < size; at += piece.length) stream.push(piece, at + piece.length >= size);
  return joined(parts);
}

describe('the limits of a save', () => {
  it('leave room for the longest games measured', () => {
    // 40 MB is the budget of a save after ten years (game.json).
    expect(limits.fileBytes).toBeGreaterThan(bankConfig.game.budgets.saveBytes);
    expect(limits.headerBytes).toBeGreaterThan(4 * headerEnd(file));
    expect(refusal(file)).toBeNull();
  });

  it('refuse a file by its size, before anything of it is read', () => {
    const large = new Uint8Array(limits.fileBytes + 1);
    expect(refusal(large)).toBe('tooLarge');
    // One at the limit is looked at, and is no save.
    expect(refusal(large.subarray(1))).toBe('notASave');
    Object.assign(limits, { fileBytes: file.length });
    expect(refusal(file)).toBeNull();
    Object.assign(limits, { fileBytes: file.length - 1 });
    expect(refusal(file)).toBe('tooLarge');
  });

  it('refuse what a file holds as soon as it is too much, however small the file', () => {
    const body = unzlibSync(file.subarray(headerEnd(file)));
    Object.assign(limits, { decodedBytes: body.length });
    expect(refusal(file)).toBeNull();
    Object.assign(limits, { decodedBytes: body.length - 1 });
    expect(refusal(file)).toBe('tooLarge');
    // 300 MB of nothing in 300 KB: refused after the first few megabytes.
    Object.assign(limits, { decodedBytes: 5_000_000 });
    const small = bomb(300_000_000);
    expect(small.length).toBeLessThan(400_000);
    const before = process.memoryUsage().arrayBuffers;
    expect(refusal(small)).toBe('tooLarge');
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(250_000_000);
  });

  it('refuse a header that claims to be longer than any is', () => {
    // The same save, with nothing but blanks added to its header: only its length can be against it.
    const at = headerEnd(file), padded = (size: number) => {
      const long = joined([file.subarray(0, at), new Uint8Array(size - (at - 9)).fill(32), file.subarray(at)]);
      new DataView(long.buffer).setUint32(5, size, true);
      return long;
    };
    expect(refusal(padded(limits.headerBytes))).toBeNull();
    expect(refusal(padded(limits.headerBytes + 1))).toBe('corrupt');
  });

  it('decode what fflate decodes, and refuse what it refuses', () => {
    for (const size of [0, 1, 65_535, 65_536, 65_537, 500_000]) {
      const body = Uint8Array.from({ length: size }, (_, i) => (i * i) % 251);
      const packed = zlibSync(body, { level: 3 });
      expect(inflateWithin(packed, size)).toEqual(body);
      if (size > 0) {
        expect(inflateWithin(packed, size - 1)).toBeNull();
        expect(() => inflateWithin(packed.subarray(0, Math.floor(packed.length / 2)), size)).toThrow();
      }
    }
    expect(() => inflateWithin(new Uint8Array(100), 1000)).toThrow();
  });
});
