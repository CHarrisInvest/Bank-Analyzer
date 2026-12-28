import {servicesMandate,servicesTerms} from './data-services';
import {bankerMandate,bankingLine,underwriterMandate,underwriterLines} from './capital-markets';
import {insurerMandate,insurerLine} from './insurer';
import {communityMandate,communityLines} from './community';
import {permitsTitleCompany,titleCompanyMandate,titleLine} from './title-company';
import {syndicationMandate,syndicationLines} from './syndications';
import {swapMandate,swapLines} from './swaps';
import {arranger,absLines} from './securitization';
import {acquiring,merchantLines} from './merchant';
import {platform, programLines} from './baas';
import {ndfiContract} from './ndfi';
import {ablContract} from './abl';
import {warehouseContract} from './warehouse';
import {agreement} from './correspondent';
import {leaseContract,equipmentLines} from './equipment';
import {agencyContract,licenseEvidence,permitsInsurance} from './agency';
import {wealthContract,wealthLines} from "./wealth";
import {trustContract} from "./trust";
import {processor} from './issuing';
import {servicingMandate, servicingLines} from './servicing';
import {mortgageMandate,mortgageLines} from "./mortgage";
import { z } from 'zod';
import raw from '../data/businesses/authority.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import type { BusinessLine, LaunchMode } from './businesses';

const id = z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
const natural = z.int().nonnegative();
const positive = z.int().positive();
const fraction = z.number().min(0).max(1);
const modes = ['partner','build','liftout','buy'] as const satisfies readonly LaunchMode[];
const entities = ['bank','bank_sub','financial_sub','bhc_sub','fhc_sub'] as const satisfies readonly BusinessLine['entity'][];
const profile = z.strictObject({
  id, entity: z.enum(entities), addonOf: id.optional(), note: z.string().trim().min(1),
  power: z.enum(['ordinary','registered','agency','smallPlace','advisory','fiduciary','insurance']),
  modes: z.array(z.enum(modes)).nonempty().refine(xs => new Set(xs).size === xs.length),
});
export const authoritySchema = versioned(1, {
  books: z.strictObject({ investment: z.literal("1690"), pickup: z.literal("7190"), expense: z.literal("8390"), mark: z.literal("9510"),
    advanceMonths: z.literal(1), benchmark: z.literal("prime"), security: z.literal("other") }),
  source: z.string().min(1), newMonths: z.literal(6), shortMonths: z.literal(3),
  planMonths: z.int().min(2).max(3), noticeMonths: z.int().min(1).max(3),
  licenseMonths: positive, smallPlaceExclusive: z.literal(5000),
  profiles: z.array(profile).nonempty(),
}).refine(({profiles}) => profiles.every((p,i) =>
  profiles.findIndex(q => q.id === p.id) === i &&
  (!p.addonOf || profiles.slice(0,i).some(q => q.id === p.addonOf && q.entity === p.entity)) &&
  ((p.entity === 'financial_sub') === (p.power === 'advisory')) &&
  (p.power !== 'smallPlace' || p.entity === 'bank') &&
  (p.power !== 'agency' || p.entity === 'fhc_sub') &&
  // 12 §3, row 31: only a financial holding company's subsidiary underwrites insurance, and it does nothing else.
  ((p.power === 'insurance') === (p.id === insurerLine)) &&
  (p.power !== 'insurance' || p.entity === 'fhc_sub') &&
  // 12 §3, row 38, and the owner, 24 December 2026: selling title insurance needs a financial holding company.
  (p.id !== titleLine || p.entity === 'fhc_sub') &&
  (p.entity !== 'fhc_sub' || p.power === 'agency' || p.power === 'registered' || p.power === 'insurance')
), 'Invalid business power, duplicate or unregistered prerequisite');
export const authority = parseConfig('businesses/authority', authoritySchema, raw);
export type AuthorityProfile = z.infer<typeof profile>;

// Player quotes are commitments in cents, never evidence of power, available cash or hires.
const team = { producers: positive, rampMonths: positive };
const route = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('partner'), counterparty: id, bankShare: fraction.gt(0).lt(1), setupCents: natural }),
  z.strictObject({ mode: z.literal('build'), ...team, platformCents: natural }),
  z.strictObject({ mode: z.literal('liftout'), ...team, signingCents: natural, guaranteesCents: natural,
    portableClients: natural, disputeRisk: fraction, attrition: fraction }),
  z.strictObject({ mode: z.literal('buy'), seller: id, priceCents: positive, incomingBookCents: positive,
    integrationCents: natural, integrationRisk: fraction }),
]);
import {cardContract} from './cards';
const terms = z.strictObject({ line: id, route, underwriter:z.union([underwriterMandate,bankerMandate]).optional(), syndication:syndicationMandate.optional(), swap:swapMandate.optional(), arranger:arranger.optional(), merchant:acquiring.optional(), platform:platform.optional(), ndfi:ndfiContract.optional(), abl:ablContract.optional(), warehouse:warehouseContract.optional(), correspondent:agreement.optional(), lease:leaseContract.optional(), agency:agencyContract.optional(), wealth:wealthContract.optional(), trust:trustContract.optional(), issuing:processor.optional(), cards:cardContract.optional(), servicing:servicingMandate.optional(), mortgage:mortgageMandate.optional(),
  insurer:insurerMandate.optional(),
  community:communityMandate.optional(),
  titleCompany:titleCompanyMandate.optional(),
  dataServices:servicesMandate.optional() }).refine(t=>
  (t.line===insurerLine)===!!t.insurer && (!t.insurer||!("producers" in t.route)||t.route.producers<=500) &&
  communityLines.includes(t.line)===!!t.community && (!t.community||!("producers" in t.route)||t.route.producers<=500) &&
  permitsTitleCompany(t.line,t.titleCompany,t.route) &&
  servicesTerms(t) &&
  underwriterLines.includes(t.line)===!!t.underwriter && (!t.underwriter||'sec' in t.underwriter===(t.line===bankingLine)) && (!t.underwriter||!("producers" in t.route)||t.route.producers<=500) &&
  syndicationLines.includes(t.line)===!!t.syndication && (!t.syndication||!("producers" in t.route)||t.route.producers<=500) &&
  swapLines.includes(t.line)===!!t.swap && (!t.swap||!("producers" in t.route)||t.route.producers<=500) &&
  absLines.includes(t.line)===!!t.arranger && (!t.arranger||!("producers" in t.route)||t.route.producers<=500) &&
  (t.merchant?merchantLines.includes(t.line)&&('producers' in t.route?t.route.producers<=500:true)&&
    (t.route.mode==='partner'?t.route.counterparty===t.merchant.processor&&
      (t.merchant.model==='referral'?t.route.bankShare>=.1&&t.route.bankShare<=.25:t.merchant.model==='iso'&&t.route.bankShare>.25)
     :t.merchant.model==='own'):!merchantLines.includes(t.line)||t.line==='merchant'&&t.route.mode==='partner'&&t.route.bankShare>=.1&&t.route.bankShare<=.25)&&
  programLines.some(id=>id===t.line)===!!t.platform && (!t.platform||
    ((t.line!=='baas_sponsor'||t.platform.heightened)&&(!('producers' in t.route)||t.route.producers<=500))) &&
  (t.line==='fund_finance')===!!t.ndfi && (!t.ndfi||!('producers' in t.route)||t.route.producers<=500) &&
  (t.line==='abl')===!!t.abl && (!t.abl||!('producers' in t.route)||t.route.producers<=500) &&
  (t.line==='warehouse_lending')===!!t.warehouse && (!t.warehouse||!('producers' in t.route)||t.route.producers<=500) &&
  (t.line==='correspondent_banking')===!!t.correspondent && (!t.correspondent||!('producers' in t.route)||t.route.producers<=500) &&
  (t.lease? equipmentLines.includes(t.line)&&(!('producers' in t.route)||t.route.producers<=500)&&
   (t.route.mode!=='partner'||t.lease.vendor?.name===t.route.counterparty):!['equipment','leasingCompany'].includes(t.line)&&!(t.line==='leasing'&&t.route.mode==='partner'))&&
  permitsInsurance(t.line,t.agency)&&(!t.agency||(!('producers' in t.route)||t.route.producers<=500))&&
  wealthLines.includes(t.line)===!!t.wealth && (!t.wealth||((t.line==='brokerDealer')===!!t.wealth.dealer && (t.line==='networking')===!!t.wealth.network &&
   (!t.wealth.network||t.route.mode==='partner'&&t.route.bankShare>=0.3&&t.route.bankShare<=0.4)&&
   (!('producers' in t.route)||t.route.producers<=500)&&
   (['advisory','ria'].includes(t.line)||!(t.wealth.fund||t.wealth.model)))) &&
  (t.line==='trust')===!!t.trust && (!t.trust||!('producers' in t.route)||t.route.producers<=500) &&
  (t.line==='ownCards')===!!t.issuing && (!t.issuing || t.route.mode!=='partner'||t.route.counterparty===t.issuing.processor) &&
  (t.line==='agentCards')===!!t.cards &&
  (!t.cards || t.route.mode!=='partner' || (t.route.counterparty===t.cards.issuer && t.route.bankShare===t.cards.bps/10000)) &&
  (t.line!=='sba'||!('producers' in t.route)||t.route.producers<=1000)&&servicingLines.includes(t.line)===!!t.servicing&&(!t.servicing||!("producers" in t.route)||t.route.producers<=1000)&&mortgageLines.includes(t.line)===!!t.mortgage&&(!t.mortgage||!('producers' in t.route)||t.route.producers<=1000));
export type BusinessTerms = z.infer<typeof terms>;
const signature = { month: natural, id: positive };
const offer = { askingCents: positive, share: fraction.gt(0) };
export const businessCommandSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...signature, action: z.literal('launch'), terms }),
  z.strictObject({ ...signature, action: z.literal('relicense'), evidence: licenseEvidence }),
  z.strictObject({ ...signature, action: z.literal('offer'), ...offer }),
  // The same agreement to a later month of the game, with the company as it names it, or with none.
  z.strictObject({ ...signature, action: z.literal('extend'), company: z.string().trim().min(1).max(80).nullable(), expires: positive, accepted: z.literal(true) }),
  z.strictObject({ ...signature, action:z.literal('convert'), merchant:acquiring.optional(), vendor:leaseContract.shape.vendor, wealth:wealthContract.optional(), counterparty:id,bankShare:fraction.gt(0).lt(1),setupCents:natural }),
  z.strictObject({ ...signature, action: z.enum(['renew','restart','cancel','runoff']) }),
]);
export type BusinessCommand = z.infer<typeof businessCommandSchema>;
const month = natural.nullable();
const review = z.strictObject({
  id: positive, kind: z.enum(['plan','notice','finra','license','powers','gse','ginnie','usda','servicer','governmentServicer']), due: natural,
  odds: fraction.nullable(), granted: z.boolean().nullable(), cost: natural,
});
const status = z.enum(['queued','review','building','expired','refused','cancelled','effective','suspended','runoff','marketplace']);
const record = z.strictObject({
  id: positive, officer:natural.optional(), terms, jurisdiction: z.string().min(1), vote: z.boolean(), signed: natural, filed: month, consent: natural,
  relicensing: z.array(z.strictObject({
    evidence: licenseEvidence, filed: positive, id: positive.nullable(), extended: z.boolean(),
    due: positive, cost: positive, restarted: month, odds: fraction.nullable(), granted: z.boolean().nullable(),
  })).nonempty().optional(),
  // Each time its agreement was made longer: the month it was signed for, and the month the agreement then runs to.
  renewals: z.array(z.strictObject({ month: positive, expires: positive })).nonempty().optional(),
  reviews: z.array(review), earliest: month, effective: month, status,
  pending: z.enum(['restart','cancel','runoff','renew']).nullable(),
  extended: z.boolean(), converts: positive.optional(),
  offer: z.strictObject({ ...offer, month: natural, stock: z.number().positive(), queue: z.number().nonnegative(), unpaid: natural }).optional(),
});
export const businessBookSchema = z.strictObject({
  next: positive, cases: z.array(record),
  events: z.array(z.strictObject({ id: positive, month: natural, message: z.string().min(1) })),
});
export type BusinessCase = z.infer<typeof record>;
export type BusinessBook = z.infer<typeof businessBookSchema>;

/** Each batch is a new, dated, reserved player action. No client-provided
 * consent, collateral, eligibility, rate or exemption flags. */
export const entityOrder = z.strictObject({
  month: natural, id: positive, action: z.enum(['capitalize','commit','advance','distribute']), amount: natural,
}).refine(o=>o.action==="commit"||o.amount>0);
export const entityBatch = z.array(entityOrder).nonempty().refine(xs =>
  new Set(xs.map(x => x.id)).size === xs.length && xs.every(x => x.month === xs[0]?.month));
export type EntityOrder = z.infer<typeof entityOrder>;
