import { bankConfig, type BankConfig } from '@denovo/config';

/** What the expense lines held of their own before Phase 7 built costs from what the bank runs on: Phase 5's fitted fixed amounts, dollars a year. */
const FITTED: Readonly<Record<string, number>> = { premises: 200_000, dataProcessing: 150_000, marketing: 80_000, professional: 200_000, other: 100_000 };

/**
 * The bank's config with three times Phase 5's fixed operating costs on the expense lines, on top
 * of its people, premises and vendors: about what Phase 1's stand-ins charged a new bank (some
 * $4.3 million a year), for tests that need a bank that burns its cash, to borrow, sell what it
 * holds or fail for want of it. Phase 5's acceptance fitted costs to banks of like size, at which
 * a new bank no longer burns its cash.
 */
export const COSTLY: BankConfig = { ...bankConfig, opex: { ...bankConfig.opex, lines: bankConfig.opex.lines.map((line) => ({ ...line, annualFixed: 3 * (FITTED[line.id] ?? line.annualFixed) })) } };
