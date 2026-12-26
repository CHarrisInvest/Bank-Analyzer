import { z } from 'zod';
import raw from '../data/ui/launch-terms.json' with { type: 'json' };
import { authority } from './authority';
import { agencyConfig } from './agency';
import { parseConfig, versioned } from './parse';

const count = z.int().nonnegative();
const positive = z.int().positive();
const share = z.number().min(0).max(1);
const name = z.string().regex(/^[A-Z][a-z]+( [a-z]+)*$/);
/** A figure, or where in `bankConfig` a config file already holds it ("service.pools.treasury.minimum"). */
const from = <S extends z.ZodType>(figure: S) => z.union([figure, z.string().regex(/^[a-z][A-Za-z]*(\.[A-Za-z0-9]+)+$/)]);
const products = Object.keys(agencyConfig.products) as [keyof typeof agencyConfig.products, ...(keyof typeof agencyConfig.products)[]];

/**
 * The terms the game proposes for a launch (12_business_lines.md §§1, 3): invented outside companies, named by kind and
 * number, and reference costs, shares and teams. `packages/sim/src/businesses/proposed-terms.ts` makes a line's terms of
 * them; the player may change each inside the bounds of `authority.ts`. No save digests this file.
 */
export const launchTermsSchema = versioned(1, {
  source: z.string().min(1),
  /** How long an outside agreement or a license runs, from the month it is signed. */
  agreementMonths: positive,
  /** The same where the end of the agreement is the end of the business for good (`ending` of `ui/launch-fields.json`). */
  onceMonths: positive,
  /** A team hired away, by the person: what it signs for and is promised, cents; and what may be lost of its customers. */
  hired: z.strictObject({ signing: count, guarantee: count, ramp: positive, dispute: share, attrition: share }),
  /** A company bought: a proposal only. Cents. */
  bought: z.strictObject({ price: positive, book: positive, integration: count, risk: share }),
  /** `partner` where the line may be entered with one, `own` where the bank may build it or hire a team: `clients` are those a hired producer brings. */
  groups: z.array(z.strictObject({
    lines: z.array(z.string().min(1)).min(1),
    partner: z.strictObject({ name, share: from(share.gt(0).lt(1)), setup: from(count) }).optional(),
    own: z.strictObject({ producers: from(positive), ramp: from(positive), platform: from(count), clients: from(count),
      /** Whether the platform is paid for each of the team, and the most customers a team can bring, whatever its size. */
      each: z.literal(true).optional(), most: from(count).optional() }).optional(),
  })).min(1),
  /** What the owner of a line that is a company of its own puts into it to form it, cents. */
  capital: z.record(z.string().min(1), positive),
  /** The outside companies a line signs with beside a partner, by their part. */
  companies: z.record(z.enum(['seller', 'cardNetwork', 'cardIssuer', 'cardProcessor', 'merchantProcessor', 'trustee', 'rater', 'backupServicer', 'clearing', 'carrier', 'swapDealer', 'panel', 'insurer', 'communityFunds', 'titleInsurer', 'licensor']), name),
  /** What a line's own agreement says where no study of its family has a middle case. */
  terms: z.strictObject({
    custodyBps: z.number(), equity: share, large: share, concentration: share, programs: positive, vendorDispute: share,
    cards: z.strictObject({ tier: positive, line: z.number(), spread: z.number(), reward: z.number(), businessShare: share }),
    brokerage: z.strictObject({ rate: share, ltv: share }),
    agencyMix: z.array(z.strictObject({ product: z.enum(products), share: share.gt(0) })).min(1),
  }),
}).superRefine(({ groups, capital }, ctx) => {
  for (const id of Object.keys(capital)) if (!authority.profiles.some((profile) => profile.id === id)) ctx.addIssue({ code: 'custom', message: `${id} is no line of business` });
  const placed = groups.flatMap((group) => group.lines);
  for (const { id, modes, entity } of authority.profiles) {
    if ((entity === 'bank') !== (capital[id] === undefined)) ctx.addIssue({ code: 'custom', message: `${id}: a company has its first capital, and a desk of the bank none` });
    const group = groups.find((one) => one.lines.includes(id));
    const has = !!group && (!modes.includes('partner') || !!group.partner) && (!!group.own || !(modes.includes('build') || modes.includes('liftout')));
    if (!has || placed.filter((other) => other === id).length !== 1) ctx.addIssue({ code: 'custom', message: `${id} needs the terms of each of its ways, once` });
  }
  for (const id of placed) if (!authority.profiles.some((profile) => profile.id === id)) ctx.addIssue({ code: 'custom', message: `${id} is no line of business` });
});
export type LaunchTermsConfig = z.infer<typeof launchTermsSchema>;
export const launchTerms: LaunchTermsConfig = parseConfig('ui/launch-terms.json', launchTermsSchema, raw);

/** An outside company as an agreement names it, "Card issuer 2" as "cardIssuer2": some terms take a key and no name. */
export const companyKey = (company: string): string => company.replace(/ (\w)/g, (_, letter: string) => letter.toUpperCase()).replace(/^./, (letter) => letter.toLowerCase());
/** The name of an invented company from either: "cardIssuer2" is "Card issuer 2". */
export const companyName = (key: string): string => key.replace(/[A-Z]|\d+/g, (part) => ` ${part.toLowerCase()}`).replace(/ +/g, ' ').trim().replace(/^./, (letter) => letter.toUpperCase());
