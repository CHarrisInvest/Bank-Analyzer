import { z } from 'zod';
import raw from '../data/ui/partnerships.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { fillText } from './guidance';
import { ConfigError, parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
const KINDS = ['partner', 'broker', 'cardIssuer', 'cardProcessor', 'merchantProcessor', 'vendor', 'clearing', 'carrier', 'secondCarrier', 'poolCompanies', 'swapDealer', 'panel', 'communitySource', 'titleInsurer', 'licensor', 'stormCover', 'program', 'lender'] as const;

/**
 * What Businesses > Partnerships says of an agreement with an outside company, by what the company is to the bank. Which
 * agreements there are and what is open are the engine's. `{share}`, `{month}`, `{fee}` and `{volume}` are the agreement's own; a
 * figure a config file holds is named by its place (`fillText`). No save digests this file.
 */
export const partnershipsUiSchema = versioned(1, {
  source: sentence,
  /** The most months from now an agreement may be made to run. */
  longest: z.int().positive(),
  kinds: z.strictObject(Object.fromEntries(KINDS.map((kind) => [kind, z.strictObject({ name: sentence, does: sentence, /** What its failure does, where its own line draws it. */ fails: sentence.optional() })])) as Record<(typeof KINDS)[number], z.ZodObject<{ name: typeof sentence; does: typeof sentence; fails: z.ZodOptional<typeof sentence> }, z.core.$strict>>),
  /** The programs of a sponsor bank, by kind. */
  programs: words('wallet', 'prepaid', 'payroll', 'hsa'),
  stages: words('coming', 'running', 'stopped', 'ending'),
  shares: words('income', 'spending', 'fees', 'policies', 'loans', 'none'),
  /** When it ends and what follows if it is not renewed. */
  ends: words('business', 'license', 'lender', 'closing', 'stops', 'windsDown', 'another', 'leaves', 'uncovered'),
  notice: words('none', 'own', 'lender', 'cover', 'steady'),
  renewals: words('order', 'started', 'atEnd', 'newCover', 'none', 'again', 'business'),
  /** Of an agreement no outside company is part of, on the page of its business: before its end, in the month of it, and after. */
  own: words('title', 'link', 'runs', 'now', 'ended'),
  fails: words('relied', 'none'),
  /** Of a company that has failed for good: under its own agreement, and where a successor goes on with another. */
  failed: words('end', 'renewal', 'notice', 'fails', 'successor', 'relied'),
  restarts: words('asks', 'itself'),
  relied: words('core', 'digital', 'origination', 'costOnly'),
  offer: z.strictObject({ program: sentence, asks: sentence, states: sentence, brokered: sentence, doubts: words('brokered', 'full'), lender: sentence }),
});
export type PartnershipsUi = z.infer<typeof partnershipsUiSchema>;

const FIGURE = /\{[a-z]+:[^{}]*\}/g;
/** The words with the figures of a config written in; what an agreement itself fills is left as it stands. */
export function partnershipsUiFrom(config: BankConfig, source: unknown = raw): PartnershipsUi {
  const fill = (value: unknown, at: string): unknown => {
    if (typeof value === 'string')
      return value.replace(FIGURE, (figure) => {
        try {
          return fillText(figure, config);
        } catch (error) {
          throw new ConfigError('ui/partnerships.json', [`${at}: ${(error as Error).message}`]);
        }
      });
    return value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, fill(one, at ? `${at}.${key}` : key)])) : value;
  };
  return fill(parseConfig('ui/partnerships.json', partnershipsUiSchema, source), '') as PartnershipsUi;
}
export const partnershipsUi = partnershipsUiFrom(bankConfig);
