/** What the screens of the sponsor lines and of correspondent banking say (`ui/families/sponsor.json`; Stage 35, E3). Pure, so that each is tested. */
import { partnershipsUi, sponsorUi } from '@denovo/config';
import type { ClientBank, ClientBankMonth, MonthRef, SponsoredProgram, SponsorMonth } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { monthNameAt, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { count, rowsOf, short } from './rows';

const words = sponsorUi, { figures } = words;
export const partnerOf = ({ partner }: Pick<SponsoredProgram, 'partner'>): string => `Program partner ${String(partner)}`;
export const bringsOf = ({ kind }: Pick<SponsoredProgram, 'kind'>): string => partnershipsUi.programs[kind];
/** Whose a program is and what it brings, to choose it by. */
export const programName = (p: Pick<SponsoredProgram, 'partner' | 'kind'>): string => `${partnerOf(p)}: ${bringsOf(p).replace(/^./, (first) => first.toLowerCase())}`;
/** What is wrong with it comes first. */
export const programStands = (p: SponsoredProgram, now: MonthRef): string =>
  words.programStages[p.failed ? 'failed' : p.held ? 'held' : p.leaving ? 'leaving' : p.signed >= now.period - 1 ? 'coming' : 'running'];
export const bankName = ({ id }: { readonly id: number }): string => `Client bank ${String(id)}`;
export function bankStands(bank: ClientBank, now: MonthRef): string {
  if (bank.failed === null) return `${words.stages[bank.stage]}.`;
  return `Failed in ${monthNameAt(now, bank.failed)}.${bank.claim > 0 ? ` ${short(bank.claim)} is claimed and written off.` : ''}${bank.waiting > 0 ? ` ${short(bank.waiting)} of draws still wait.` : ''}`;
}
/** A sum a month as typed, in cents, or what is wrong with it. */
export function readSearch(text: string): { readonly cents: number; readonly problem?: string } {
  const cents = text.trim() === '' ? NaN : Math.round(Number(text.replace(/[\s,$]/g, '')) * 100), most = words.searchMost;
  return cents >= 0 && cents <= most ? { cents } : { cents: 0, problem: `Enter an amount from $0 to ${formatMoneyFull(most / 100, { cents: false })}.` };
}

export const sponsorIncome = (m: SponsorMonth): number => m.monthly + m.interchange;
export const sponsorCosts = (m: SponsorMonth): number => m.partner + m.payroll + m.payout + m.running + m.interest;
export function sponsorRows(months: readonly SponsorMonth[], hsa: boolean, processed: boolean, deposits: number): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { row, money, standing, ratio } = rowsOf(figures, months), of = (part: number, all: number, what: string) => (all > 0 ? `${share(part / all, 1)} of ${what}.` : undefined);
  return [
    standing('accounts', (m) => m.customers, count, `${count(now.won)} won and ${count(now.lost)} lost in the month.`), standing('active', (m) => m.active, count, of(now.active, now.customers, 'the accounts')),
    standing('balances', (m) => m.balance, short, now.funded > 0 ? `${formatMoneyFull(now.balance / now.funded / 100, { cents: false })} for each of ${count(now.funded)} accounts with money in them.` : undefined),
    ratio('concentration', (m) => m.largest, (m) => m.balance, 'No deposits', (value) => share(value)), { ...row('leaning', () => (deposits > 0 ? share(now.balance / deposits, 1) : 'No deposits')), year: 'Not kept' },
    standing('uninsured', (m) => m.uninsured, short, of(now.uninsured, now.balance, 'their deposits')), ...(hsa ? [] : [standing('brokered', (m) => m.brokered, short, of(now.brokered, now.balance, 'their deposits'))]),
    money('monthly', (m) => m.monthly), ...(hsa ? [] : [money('interchange', (m) => m.interchange)]), money('distribution', (m) => -m.distribution), ...(processed ? [money('processor', (m) => -m.processor)] : []),
    money('people', (m) => -(m.payroll + m.payout)), money('oversight', (m) => -m.oversight), money('search', (m) => -m.search), money('running', (m) => -(m.running - m.oversight - m.search)), ...(hsa ? [money('interest', (m) => -m.interest)] : []),
    money('result', (m) => sponsorIncome(m) - sponsorCosts(m), undefined, true),
  ];
}

export const bankIncome = (m: ClientBankMonth): number => m.fees - m.partner + m.lending + m.placing;
export const bankCosts = (m: ClientBankMonth): number => m.paid + m.payroll + m.payout + m.running + m.provision + m.gone;
export function bankRows(months: readonly ClientBankMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { money, standing } = rowsOf(figures, months);
  return [
    standing('banks', (m) => m.customers, count, `${count(now.won)} won and ${count(now.lost)} lost in the month.`), standing('theirs', (m) => m.theirs, short), standing('ours', (m) => m.ours, short), standing('lent', (m) => m.lent, short, `${short(now.unused)} more is promised to them.`),
    money('service', (m) => m.fees - m.partner), money('lending', (m) => m.lending), money('placing', (m) => m.placing), money('paid', (m) => -m.paid), money('people', (m) => -(m.payroll + m.payout)), money('clearing', (m) => -m.running, `${count(now.payments)} payments in the month.`), money('losses', (m) => -(m.provision + m.gone)),
    money('result', (m) => bankIncome(m) - bankCosts(m), undefined, true),
  ];
}
