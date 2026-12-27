import { z } from 'zod';
import raw from '../../data/ui/families/wealth.json' with { type: 'json' };
import { bankConfig, type BankConfig } from '../bank';
import { versioned } from '../parse';
import { BROKER_SERVICES } from './brokerage-services';
import { act, each, keyed, readWords, sentence, topics } from './family-words';

/** The orders of these businesses beside the terms every service desk has: the terms of the services they offer, and the monthly record of what linked clients hold at the bank. */
export const WEALTH_ORDERS = ['policy', 'linked'] as const;
/** What the screens say of the investment program and the advisers (12 §4.4, IDs 25 to 28; Stage 35, E7). A figure a config file holds is named by its place; what has no colon the screen fills. No save digests this file. */
export const wealthUiSchema = versioned(1, {
  source: sentence,
  /** By kind of business: an outside broker's program, one with services of its own, advice in the bank, and a registered adviser. */
  how: each(z.array(z.strictObject({ title: sentence, says: sentence, /** Told only where the agreement has it. */ service: z.enum(BROKER_SERVICES).optional() })).min(1), 'network', 'program', 'advice', 'registered', 'dealer'),
  products: each(z.strictObject({ name: sentence, says: sentence }), 'managed', 'fund', 'model', 'delivered', 'deliveredSweep'),
  /** Of clients an outside broker serves, whose accounts are all of one kind. */
  brokers: z.strictObject({ name: sentence, says: sentence }),
  apart: z.strictObject({ broker: sentence.includes('{owed}'), own: sentence.includes('{owed}') }),
  /** Of a business without clients: before the first, and after the last. `idle`: of what clients pay while it is stopped or closing. */
  none: sentence, gone: sentence, idle: sentence,
  schedules: keyed('tiered', 'blended', 'broker'),
  prices: sentence.includes('{price}'),
  advisers: keyed('there', 'outside', 'left', 'joins', 'none'),
  score: keyed('good', 'poor'),
  risk: keyed('usual', 'more'),
  slump: sentence.includes('{fall}'),
  funds: keyed('soon', 'now', 'none'),
  look: keyed('holds', 'short', 'leaves'),
  services: z.strictObject({
    title: sentence,
    none: sentence,
    live: sentence,
    coming: sentence.includes('{month}'),
    halted: sentence,
    /** Of a service of a business that is not at work, and of one that closes. */
    stopped: sentence, ended: sentence,
    names: keyed(...BROKER_SERVICES),
    /** What each came to at the last close. */
    holds: keyed(...BROKER_SERVICES),
    calls: sentence,
    /** Beside the sweep: deposits the insurance does not reach, and a bank that may not take them. */
    uninsured: sentence.includes('{amount}'),
    shut: sentence,
  }),
  orders: each(act, ...WEALTH_ORDERS),
  /** Why the terms of its services cannot be set. */
  shut: keyed('plain', 'closing'),
  /** Of the terms of its services: what the coming month would run on, and what a rule makes of them. */
  runs: keyed('as', 'closer', 'rate', 'free', 'paid', 'ltv'),
  linked: keyed('clients', 'holds', 'covered', 'over', 'nobody', 'noBooks', 'was', 'unproven', 'recorded', 'noSweep', 'closing', 'ahead'),
  /** The broker-dealer's net capital, its clients' money and its loans. */
  dealer: keyed('good', 'poor', 'equity', 'deductions', 'net', 'required', 'excess', 'member', 'apart', 'lent', 'lost'),
  /** Accounts brought over from the outside broker: `part` is how many usually come, which nobody can choose. */
  delivery: act.extend({
    from: sentence, usual: sentence, comes: sentence, states: sentence, part: z.strictObject({ consent: z.number().positive().max(1), portable: z.number().min(0).max(1), disputed: z.number().min(0).max(1) }),
    bars: keyed('none', 'signed', 'busy'), stops: keyed('work', 'open', 'run', 'services', 'trades', 'terms', 'room', 'closed'),
    /** After trades that have to settle first, where the broker-dealer has no room besides. */
    beside: keyed('room', 'closed'),
  }),
  topics: topics(...WEALTH_ORDERS, 'delivery'),
  launch: keyed('people', 'outside', 'program', 'running', 'capacity', 'starts', 'oversight', 'broker', 'plain', 'study', 'capital'),
});
export type WealthUi = z.infer<typeof wealthUiSchema>;
export const wealthUiFrom = (config: BankConfig, source: unknown = raw): WealthUi => readWords('wealth', wealthUiSchema, source, config);
export const wealthUi = wealthUiFrom(bankConfig);
