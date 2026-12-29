/** What an insurance agency's agreement may hold beside the usual (12_business_lines.md §4.5; Stage 35, E8): which kinds of cover it sells, with the licenses they need, and a second insurer beside the first. */
import { z } from 'zod';
import raw from '../../data/ui/families/agency-books.json' with { type: 'json' };
import { agencyConfig, type AgencyContract, type InsuranceProduct } from '../agency';
import type { BusinessTerms } from '../authority';
import { launchTerms } from '../launch-terms';
import { parseConfig, versioned } from '../parse';

const share = z.number().positive().max(1);
const schema = versioned(1, { source: z.string().min(1), books: z.record(z.string().regex(/^[a-z][A-Za-z]*$/), z.partialRecord(z.enum(Object.keys(agencyConfig.products) as [InsuranceProduct, ...InsuranceProduct[]]), share)), second: share });
/** What an agency may sell, by name, in parts of its new premium. */
export const agencyBooks = parseConfig('ui/families/agency-books.json', schema, raw);

/** Where the form asks what an agency sells: no place of the terms, which hold the parts and the licenses. */
export const BOOK = 'agency.book', SECOND = 'agency.alternate';
/** The name of what an agreement sells; `other` where it is none of those the form offers. */
export function bookOf({ agency }: BusinessTerms): string | undefined {
  if (!agency) return undefined;
  const { mix } = agency, same = (parts: Readonly<Partial<Record<InsuranceProduct, number>>>) => Object.keys(parts).length === mix.length && mix.every((x) => Math.abs((parts[x.product] ?? 0) - x.share) < 1e-9);
  return Object.entries(agencyBooks.books).find(([, parts]) => same(parts))?.[0] ?? 'other';
}
/** The terms with an agency part of them changed. */
export function withAgency(terms: BusinessTerms, at: string, value: unknown): BusinessTerms {
  const { agency } = terms;
  if (!agency) return terms;
  const to = (part: Partial<AgencyContract>): BusinessTerms => ({ ...terms, agency: { ...agency, ...part } });
  if (at === BOOK) {
    const parts = agencyBooks.books[String(value)];
    if (!parts) return terms;
    const mix = Object.entries(parts).map(([product, part]) => ({ product: product as InsuranceProduct, share: part }));
    return to({ mix, licenses: [...new Set(mix.map((x) => agencyConfig.products[x.product].license))] });
  }
  if (value !== true) { const { ...rest } = agency; delete rest.alternate; return { ...terms, agency: rest }; }
  // The second insurer appoints it for as long as the first.
  return agency.alternate ? terms : to({ alternate: { carrier: `${launchTerms.companies.carrier ?? ''} ${agency.carrier.endsWith(' 2') ? '1' : '2'}`, end: agency.appointmentEnd, share: agencyBooks.second } });
}
