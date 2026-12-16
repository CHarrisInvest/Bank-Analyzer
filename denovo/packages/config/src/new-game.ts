import { z } from 'zod';
import raw from '../data/player/new-game.json' with { type: 'json' };
import { ECONOMIC_VOLATILITIES } from './macro';
import { TENURES } from './network';
import { parseConfig, versioned } from './parse';

/** Charters offered to a new bank (10_capital_and_regulation.md §1). */
export const CHARTERS = ['national', 'stateMember', 'stateNonmember'] as const;
export type Charter = (typeof CHARTERS)[number];
/** Starting business models (21_new_game_and_onboarding.md §4). */
export const BUSINESS_MODELS = ['consumer', 'commercial'] as const;
export type BusinessModel = (typeof BUSINESS_MODELS)[number];

const dollars = z.number().int().positive();
const range = z
  .strictObject({ min: dollars, max: dollars, default: dollars, step: dollars })
  .refine((r) => r.min <= r.default && r.default <= r.max, { message: 'default must lie between min and max' });
const products = z.strictObject({
  /** Ids of the loan and deposit products the bank opens with. */
  loans: z.array(z.string().min(1)).min(1),
  deposits: z.array(z.string().min(1)).min(1),
});

/** Choices and ranges of the new-game flow (21_new_game_and_onboarding.md §3-§5). */
export const newGameConfigSchema = versioned(1, {
  defaultCharter: z.enum(CHARTERS),
  defaultBusinessModel: z.enum(BUSINESS_MODELS),
  /** How eventful the economy is unless the player chooses otherwise. */
  defaultVolatility: z.enum(ECONOMIC_VOLATILITIES),
  businessModels: z.strictObject({ consumer: products, commercial: products }),
  /** Capital raised from investors, dollars. */
  capital: range,
  /** Costs before opening, expensed at opening, dollars. */
  preOpeningCosts: range,
  /** Offering price and par value per share, dollars: par goes to common stock, the rest to surplus. */
  share: z.strictObject({ price: z.number().positive(), par: z.number().positive(), organizers: z.number().min(0.15).max(0.4), community: z.number().positive() }).refine((s) => s.organizers + s.community < 1 && s.par <= s.price, { message: 'par cannot exceed the offering price' }),
  /** Length of the business plan shown before opening, months. */
  planMonths: z.number().int().min(12).max(60),
  /** How the first branch, the main office, is had unless the new game says otherwise (21 §6): leased and fitted out, bought, or built (the bank opening in a modular building beside the site). */
  firstBranch: z.enum(TENURES),
  /** The county selected to begin with is the one whose deposit market is nearest this size, dollars. */
  recommendedCountyDeposits: dollars,
});
export type NewGameConfig = z.infer<typeof newGameConfigSchema>;
export const newGameConfig: NewGameConfig = parseConfig('player/new-game.json', newGameConfigSchema, raw);
