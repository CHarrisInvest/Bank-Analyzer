import { ratings, groupConfig, type BankConfig } from '@denovo/config';
import type { SaveIdentity } from '@denovo/data-schema';
import { fingerprint } from '../core/hash';
import type { EngineAssets } from '../game/state';

// Raise for incompatible engine semantics that do not appear in config or in the state layout.
// 60, 2026-12-26, Stage 34: the reserve on loans one payment behind, all the interest missed paid on catching up, home construction loans recorded as drawn, and owned companies’ debts in the bank’s ratios.
// 61, 2026-12-26, the rest of Stage 34: where the other banks’ fees come from, one rule for common costs, orders judged as they are signed, one rule for who decides, tax paid from cash on every line, promises on the bank’s lines.
// 62, 2026-12-29, after Stage 36 (item 155): when a loan is led and what its other banks are paid: no discount for resale, the agent’s fee on top of the loan’s rate, what is short of face out of the arrangement fee, and half of the kept piece closed.
// 63, 2026-12-29 (9.36.46 overturned): where other banks are paid some of the fee on a led loan, the same rate on the piece the bank keeps is earned over its life.
// 64, 2026-12-30, the review of Phase 9, stage 1: securities orders filled in turn, a sale out of held to maturity taking the lots it names, a purchase cut to the cash there; consents found by their terms, a contribution beside an answer for support; what a new license is asked for at the month’s prices.
// 65, 2026-12-30, the review of Phase 9, stage 2: what a pool pays above its notes stays with the owners of a residual written off, and the weight it carries; the community bank leverage framework is elected on all four tests, and grace is for a bank that met them.
// 66, 2026-12-30, the review of Phase 9, stage 3: the days a bank lasts judged at the worst day up to the target, one allowance for wholesale funding, and lending held to the board’s limits by a walk of the month’s own funding.
// 67, 2026-12-30, after the review of Phase 9 (9.R.26): a sale leaves every lender covered by what it takes, one rule for an agreement about to end, support held to what the holding company’s bills leave, and a title license in another state at the month’s prices.
export const RULE_VERSION = 67;

const encoder = new TextEncoder();

/** Object construction order may differ in the CLI and browser. Array order is significant,
 * including every ID, county FIPS, branch row, seed column and product position. */
function digest(input: unknown, config = false): string {
  const json = JSON.stringify(input, (key, value: unknown) => {
    if (ArrayBuffer.isView(value)) {
      return [value.constructor.name, value.byteLength, fingerprint(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))];
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const field of Object.keys(record).sort()) {
      if (config) {
        if (['label', 'description', 'name', 'what', 'termsSource', 'guaranteeSource', 'surveyName'].includes(field) && typeof record[field] === 'string') continue;
        // Exclude only the display strings on known structures. Gate values, approval
        // IDs and channel costs still affect play, as do units outside marketing.
        if (typeof record[field] === 'string' && (
          (field === 'message' && 'kind' in record && 'value' in record) ||
          (field === 'agency' && 'applicationCost' in record) ||
          (field === 'unit' && 'costPerAccount' in record)
        )) continue;
        // Deposit source is an economic classification. Other source fields cite evidence.
        if (field === 'source' && !('offered' in record)) continue;
        if (key === 'game' && (field === 'budgets' || field === 'profit')) continue;
      }
      result[field] = record[field];
    }
    return result;
  });
  return fingerprint(encoder.encode(json));
}

export function saveIdentity(config: BankConfig, assets?: EngineAssets): SaveIdentity {
  return {
    rules: RULE_VERSION,
    config: digest({ ...config, groupConfig, ratings }, true),
    dataVersion: assets?.dataVersion ?? null,
    economy: digest([assets?.macro, assets?.regional]),
    markets: digest([assets?.industry, assets?.markets]),
  };
}
