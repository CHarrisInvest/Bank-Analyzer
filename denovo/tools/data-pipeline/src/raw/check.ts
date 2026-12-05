import { readdir } from 'node:fs/promises';
import path from 'node:path';
import type { FileRule, Location, RawItem } from './inventory';
import { listZipEntries } from '../io/zip';

export interface RuleResult {
  rule: FileRule;
  satisfied: boolean;
  /** Path relative to the raw dir of the file that satisfied the rule. */
  file?: string;
  /** Why a candidate file was rejected (e.g. a zip missing expected entries). */
  problems: string[];
}

/** ok: everything found. partial: only preferred files absent. missing: a required file absent. absent: optional item not supplied. */
export type ItemState = 'ok' | 'partial' | 'missing' | 'absent';

export interface ItemResult {
  item: RawItem;
  state: ItemState;
  rules: RuleResult[];
}

export interface InventoryReport {
  rawDir: string;
  phase: number;
  items: ItemResult[];
  /** Items that fail the gate for `phase`: needed by now and missing a required file. */
  blocking: ItemResult[];
  /** Required-later items that are missing but not yet needed. */
  neededLater: ItemResult[];
}

async function listDir(dir: string, cache: Map<string, string[]>): Promise<string[]> {
  const cached = cache.get(dir);
  if (cached) return cached;
  let names: string[] = [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    names = entries.filter((e) => e.isFile()).map((e) => e.name).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  cache.set(dir, names);
  return names;
}

async function tryLocation(
  rawDir: string,
  location: Location,
  cache: Map<string, string[]>,
): Promise<{ file?: string; problems: string[] }> {
  const names = (await listDir(path.join(rawDir, location.dir), cache)).filter((n) => location.pattern.test(n));
  const problems: string[] = [];
  for (const name of names) {
    const relative = `${location.dir}/${name}`;
    if (!location.zipEntries) return { file: relative, problems };
    let entries: string[];
    try {
      entries = await listZipEntries(path.join(rawDir, location.dir, name));
    } catch (error) {
      problems.push(`${relative}: not a readable zip (${(error as Error).message})`);
      continue;
    }
    const lacking = location.zipEntries.filter((p) => !entries.some((e) => p.test(e)));
    if (lacking.length === 0) return { file: relative, problems };
    problems.push(`${relative}: zip has no entry matching ${lacking.map(String).join(', ')}`);
  }
  return { problems };
}

async function checkRule(rawDir: string, rule: FileRule, cache: Map<string, string[]>): Promise<RuleResult> {
  const problems: string[] = [];
  for (const location of rule.anyOf) {
    const outcome = await tryLocation(rawDir, location, cache);
    if (outcome.file) return { rule, satisfied: true, file: outcome.file, problems: [] };
    problems.push(...outcome.problems);
  }
  return { rule, satisfied: false, problems };
}

function itemState(rules: readonly RuleResult[]): ItemState {
  const requiredMissing = rules.some((r) => r.rule.level === 'required' && !r.satisfied);
  if (requiredMissing) return 'missing';
  if (rules.every((r) => r.satisfied)) return 'ok';
  const hasRequired = rules.some((r) => r.rule.level === 'required');
  const anyFound = rules.some((r) => r.satisfied);
  return hasRequired || anyFound ? 'partial' : 'absent';
}

/**
 * Check data/raw against the inventory. `phase` is the roadmap phase being built: items needed by
 * that phase gate the build, later ones are reported but do not block.
 */
export async function checkInventory(
  rawDir: string,
  inventory: readonly RawItem[],
  phase = 0,
): Promise<InventoryReport> {
  const cache = new Map<string, string[]>();
  const items: ItemResult[] = [];
  for (const item of inventory) {
    const rules: RuleResult[] = [];
    for (const rule of item.rules) rules.push(await checkRule(rawDir, rule, cache));
    items.push({ item, state: itemState(rules), rules });
  }
  const missing = items.filter((r) => r.state === 'missing');
  const neededNow = (r: ItemResult) => r.item.neededByPhase !== undefined && r.item.neededByPhase <= phase;
  return {
    rawDir,
    phase,
    items,
    blocking: missing.filter(neededNow),
    neededLater: missing.filter((r) => !neededNow(r)),
  };
}

const STATE_LABEL: Record<ItemState, string> = {
  ok: 'OK',
  partial: 'PARTIAL',
  missing: 'MISSING',
  absent: 'not supplied',
};

/** Plain-text report: one line per item, then the detail of anything not fully present. */
export function formatReport(report: InventoryReport): string {
  const lines: string[] = [`Raw data check: ${report.rawDir} (gating for Phase ${report.phase})`, ''];
  for (const { item, state, rules } of report.items) {
    const found = rules.filter((r) => r.satisfied).length;
    const status = item.status === 'R+' ? `R+ (Phase ${item.neededByPhase})` : item.status;
    lines.push(
      `#${String(item.id).padStart(2)}  ${STATE_LABEL[state].padEnd(12)} ${status.padEnd(13)} ${item.title}  [${found}/${rules.length}]`,
    );
    for (const result of rules) {
      if (result.satisfied) continue;
      if (state === 'absent') continue;
      lines.push(`       ${result.rule.level === 'required' ? 'missing' : 'not supplied (preferred)'}: ${result.rule.label}`);
      for (const problem of result.problems) lines.push(`         ${problem}`);
    }
  }
  lines.push('');
  if (report.neededLater.length > 0) {
    lines.push(
      `Needed later: ${report.neededLater.map((r) => `#${r.item.id} (Phase ${r.item.neededByPhase})`).join(', ')}`,
    );
  }
  lines.push(
    report.blocking.length === 0
      ? `PASS: every file required for Phase ${report.phase} is present.`
      : `FAIL: required for Phase ${report.phase} but missing: ${report.blocking.map((r) => `#${r.item.id}`).join(', ')}`,
  );
  return lines.join('\n');
}
