import { bankConfig, type BankConfig } from '@denovo/config';

/**
 * The bank's config with three times the fixed operating costs of `costs/opex.json`, about what
 * Phase 1's stand-ins charged a new bank (some $4.3 million a year): for tests that need a bank
 * that burns its cash, to borrow, sell what it holds or fail for want of it. Phase 5's acceptance
 * fitted costs to banks of like size, at which a new bank no longer burns its cash.
 */
export const COSTLY: BankConfig = { ...bankConfig, opex: { ...bankConfig.opex, lines: bankConfig.opex.lines.map((line) => ({ ...line, annualFixed: line.annualFixed * 3 })) } };
