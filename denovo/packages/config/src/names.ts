import { z } from 'zod';
import raw from '../data/names/name-bank.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const words = z.array(z.string().min(1)).min(1);
const forms = z.array(z.string().regex(/\{stem\}/, 'every form must use {stem}')).min(1);

/** Word lists and patterns for fictional institution names (02_data_pipeline.md §3.3). */
export const nameBankSchema = versioned(1, {
  stems: words,
  qualifiers: words,
  forms: z.strictObject({ bank: forms, savingsBank: forms, holdingCompany: forms, creditUnion: forms }),
  /**
   * Names the generator must never produce, as `nameHash` values: the few it could assemble that
   * are a real institution's name. The data pipeline fills this in for the copy that ships, where
   * the real names themselves cannot go.
   */
  blocked: z.array(z.number().int().nonnegative()).optional(),
});
export type NameBank = z.infer<typeof nameBankSchema>;
export type NameKind = keyof NameBank['forms'];

export const nameBank: NameBank = parseConfig('names/name-bank.json', nameBankSchema, raw);

/** 32-bit integer hash of (seed, attempt, salt); integer arithmetic only, so identical everywhere. */
function mix(seed: number, attempt: number, salt: number): number {
  let h = (seed | 0) ^ Math.imul(attempt + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

const KIND_SALT: Record<NameKind, number> = { bank: 101, savingsBank: 151, holdingCompany: 211, creditUnion: 307 };

const assemble = (pattern: string, stem: string, qualifier: string): string => pattern.replace('{stem}', stem).replace('{qualifier}', qualifier);

/** 32-bit hash of a name exactly as written (FNV-1a); integer arithmetic only, so identical everywhere. */
export function nameHash(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Every distinct name `generateName` can assemble from a name bank, of any kind. */
export function assemblableNames(bank: NameBank): string[] {
  const names = new Set<string>();
  for (const patterns of Object.values(bank.forms)) {
    for (const pattern of patterns) {
      const qualifiers = pattern.includes('{qualifier}') ? bank.qualifiers : [''];
      for (const stem of bank.stems) for (const qualifier of qualifiers) names.add(assemble(pattern, stem, qualifier));
    }
  }
  return [...names];
}

/**
 * Deterministic fictional name for `seed` (an internal ID). `isTaken` is asked about each candidate;
 * the first one it accepts is returned. A name on the bank's blocked list is never offered. Throws
 * if no free name is found.
 */
export function generateName(
  kind: NameKind,
  seed: number,
  bank: NameBank,
  isTaken: (name: string) => boolean,
  maxAttempts = 2000,
): string {
  const patterns = bank.forms[kind];
  const base = KIND_SALT[kind];
  const blocked = bank.blocked && bank.blocked.length > 0 ? new Set(bank.blocked) : null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const pattern = patterns[mix(seed, attempt, base) % patterns.length] ?? '';
    const stem = bank.stems[mix(seed, attempt, base + 1) % bank.stems.length] ?? '';
    const qualifier = bank.qualifiers[mix(seed, attempt, base + 2) % bank.qualifiers.length] ?? '';
    const name = assemble(pattern, stem, qualifier);
    if (blocked?.has(nameHash(name))) continue;
    if (!isTaken(name)) return name;
  }
  throw new Error(`No free ${kind} name for seed ${seed} after ${maxAttempts} attempts`);
}
