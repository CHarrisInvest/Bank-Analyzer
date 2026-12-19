import { z } from 'zod';
import { parseConfig, versioned } from './parse';
import raw from '../data/businesses/treasury.json' with { type: 'json' };
import { CONTROL_MODES } from './player';

export const treasuryModules = [
  'achOrigin',
  'remoteCapture',
  'positivePay',
  'domesticWire',
  'internationalWire',
  'lockbox',
  'reconciliation',
  'sweep',
] as const;
export type TreasuryModule = (typeof treasuryModules)[number] | 'integratedPayables';
const positive = z.int().positive(),
  share = z.number().min(0).max(1),
  count = z.int().nonnegative();
const tariff = z.strictObject({ units: positive, price: positive, cost: positive, hard: z.boolean() });
const band = z.tuple([positive, positive]).refine(([a, b]) => a <= b);
export const treasurySchema = versioned(1, {
  source: z.string().min(1),
  modules: z.record(z.enum(treasuryModules), tariff),
  payables:tariff,
  middleUnits: positive,
  interface: positive,
  collected: share,
  adoption: share,
  controls: share,
  shockCapacity: share,
  wireRisk: share,
  appeal: share,
  primary: share,
  points: positive,
  thresholdAssets: positive,
  thresholdClients: positive,
  boxes: z.strictObject({
    capacity: positive,
    rent: positive,
    space: positive,
    perBox: positive,
    release: positive,
    turn: share,
    utilization: share,
  }),
  study: z.strictObject({
    balance: positive,
    spread: share,
    ramp: positive,
    rates: z.tuple([share, share, share]),
    overhead: positive,
    team: positive,
    setup: positive,
    months: positive,
    partnerBand: band,
    buildBand: band,
  }),
}).refine(
  (t) => Object.values(t.modules).reduce((n, m) => n + m.units * m.price, 0) === 25000 && t.middleUnits === 10,
);
export const treasuryConfig = parseConfig('businesses/treasury', treasurySchema, raw);
export const treasuryTerms = z
  .strictObject({
    middle: share,
    adoption: share,
    concession: share,
    sweep: z.enum(['none', 'repo', 'mmf']),
    fraction: share,
    spread: z.number().min(-0.1).max(0.1),
  })
  .refine((t) => t.sweep !== 'none' || t.fraction === 0);
export type TreasuryTerms = z.infer<typeof treasuryTerms>;
export const boxTerms = z.strictObject({
  office: count,
  capacity: count.max(treasuryConfig.boxes.capacity),
  rent: positive.max(100000),
  mode: z.enum(CONTROL_MODES),
});
export const treasuryOrder = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('terms'), month: count, id: positive, terms: treasuryTerms }),
  z.strictObject({ action: z.literal('boxes'), month: count, terms: boxTerms }),
  z.strictObject({
    action: z.literal('transfer'),
    month: count,
    id: positive,
    counterparty: z.string().trim().min(1).max(80),
    cost: count,
  }),
]);
export type TreasuryOrder = z.infer<typeof treasuryOrder>;
export type BoxTerms = z.infer<typeof boxTerms>;
