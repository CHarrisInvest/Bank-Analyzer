/** The words for what the engine reports by key: alerts, changes, modes, charters. */
import type { BusinessModel, Charter, ControlMode, DecisionArea, EconomicVolatility, ManagementStyle } from '@denovo/config';
import type { Alert, ChangeEntry, MonthRef, StopCondition } from '@denovo/sim';
import { formatMoney, formatMonth, formatMonthShort, formatPercent } from '@denovo/ui';
import type { LoadFailure } from './engine/api';

export const monthName = (m: MonthRef) => formatMonth({ year: m.year, month: m.monthOfYear });
export const monthShort = (m: MonthRef) => formatMonthShort({ year: m.year, month: m.monthOfYear });

export const MODE_NAMES: Record<ControlMode, string> = { manual: 'Manual', policy: 'Policy', delegated: 'Delegated' };

export const AREA_NAMES: Record<DecisionArea | 'corporate', string> = {
  depositPricing: 'Deposit pricing',
  loanPricing: 'Loan pricing',
  securities: 'Securities',
  funding: 'Funding',
  corporate: 'Corporate',
};

export const STYLE_NAMES: Record<ManagementStyle, string> = { handsOn: 'Hands-on', balanced: 'Balanced', chair: 'Chair' };

export const STYLE_NOTES: Record<ManagementStyle, string> = {
  handsOn: 'You make every decision yourself each month.',
  balanced: 'You set loan pricing yourself. Deposit rates, investments and funding follow rules you set.',
  chair: 'Department heads run day-to-day decisions. You set direction and step in when you choose.',
};

export const VOLATILITY_NAMES: Record<EconomicVolatility, string> = { calm: 'Calm', historical: 'Historical', turbulent: 'Turbulent' };

export const VOLATILITY_NOTES: Record<EconomicVolatility, string> = {
  calm: 'Recessions come less often and are more often mild. Fewer shocks.',
  historical: 'Recessions and shocks come about as often, and as hard, as they have since 1985.',
  turbulent: 'Recessions come more often and more of them are severe. More shocks.',
};

export const CHARTER_NAMES: Record<Charter, string> = { national: 'National bank', stateMember: 'State member bank', stateNonmember: 'State nonmember bank' };

export const CHARTER_FACTS: Record<Charter, { supervisor: string; chartered: string; note: string }> = {
  national: {
    supervisor: 'Office of the Comptroller of the Currency',
    chartered: 'Federal charter',
    note: 'One supervisor and one rulebook in every state. A member of the Federal Reserve System.',
  },
  stateMember: {
    supervisor: 'Federal Reserve and the state banking department',
    chartered: 'State charter',
    note: 'Chartered by the home state and a member of the Federal Reserve System.',
  },
  stateNonmember: {
    supervisor: 'FDIC and the state banking department',
    chartered: 'State charter',
    note: 'Chartered by the home state. The most common choice for a new community bank.',
  },
};

/** The line under the bank's name on its charter, by charter and home state. */
export function charterAuthority(charter: Charter, stateName: string): string {
  return charter === 'national' ? 'Office of the Comptroller of the Currency' : `${stateName} banking department`;
}

export const MODEL_NAMES: Record<BusinessModel, string> = { consumer: 'Consumer bank', commercial: 'Commercial bank' };

export const MODEL_FACTS: Record<BusinessModel, { strengths: string; watch: string }> = {
  consumer: {
    strengths: 'Many small deposits from households, and a spread of small loans.',
    watch: 'Loans grow slowly, and margins are thin while the bank is small.',
  },
  commercial: {
    strengths: 'Loans grow faster, and business customers bring their operating accounts.',
    watch: 'Fewer, larger loans: a single loss matters more, and business balances often exceed the insurance limit.',
  },
};

const money = (dollars: number | undefined) => formatMoney(dollars ?? 0);
const ratio = (value: number | undefined) => formatPercent(value ?? 0, { kind: 'ratio' });

/** One sentence per alert: what happened, with its figure. */
export function alertText(alert: Alert): string {
  switch (alert.kind) {
    case 'borrowedFunds':
      return `The bank borrowed ${money(alert.amount)} overnight to keep cash at its minimum.`;
    case 'securitiesSoldForCash':
      return `Securities of ${money(alert.amount)} were sold to raise cash.`;
    case 'cashBelowMinimum':
      return `Cash ended the month ${money(alert.amount)} below the operating minimum.`;
    case 'notWellCapitalized':
      return `The bank is no longer well capitalized. Its leverage ratio is ${ratio(alert.ratio)}.`;
    case 'deNovoLeverageShortfall':
      return `The leverage ratio of ${ratio(alert.ratio)} is below the 8% required of a new bank.`;
    case 'criticallyUndercapitalized':
      return `The bank is critically undercapitalized, with tangible equity at ${ratio(alert.ratio)} of assets.`;
    case 'liquidityFailure':
      return 'The bank could not meet its obligations and was closed.';
    case 'capitalFailure':
      return 'The bank stayed critically undercapitalized and was closed.';
  }
}

export const STOP_TEXT: Record<StopCondition | 'failure', string> = {
  redAlert: 'Stopped for a serious alert.',
  anyAlert: 'Stopped for an alert.',
  quarterEnd: 'Stopped at the quarter end.',
  failure: 'The bank was closed.',
  borrowedFunds: 'Stopped because the bank borrowed overnight.',
  securitiesSoldForCash: 'Stopped because securities were sold for cash.',
  cashBelowMinimum: 'Stopped because cash fell below the minimum.',
  notWellCapitalized: 'Stopped because the bank is no longer well capitalized.',
  deNovoLeverageShortfall: 'Stopped because the leverage ratio fell below the new-bank requirement.',
  criticallyUndercapitalized: 'Stopped because the bank is critically undercapitalized.',
  liquidityFailure: 'The bank was closed.',
  capitalFailure: 'The bank was closed.',
};

const SETTING_NAMES: Record<string, string> = {
  autoInvest: 'Automatic investing',
  'autoInvest.targetCashShareOfAssets': 'Target cash share of assets',
  'autoInvest.class': 'Security bought',
  'autoInvest.maturityMonths': 'Maturity of securities bought',
  'autoInvest.designation': 'Designation of securities bought',
  minimumCashShareOfDeposits: 'Minimum cash share of deposits',
  cblrElected: 'Community bank leverage ratio election',
  'funding.borrowed': 'Borrowed overnight',
  'funding.repaid': 'Repaid overnight borrowing',
  'funding.securitiesSold': 'Securities sold for cash',
  'securities.invested': 'Spare cash invested',
};

const TEXT_VALUES: Record<string, string> = { afs: 'Available for sale', htm: 'Held to maturity', ...MODE_NAMES };

export interface ChangeLine {
  readonly what: string;
  readonly from: string | null;
  readonly to: string;
}

/** A change-list entry in words. `nameOf` turns a product or security id into its name. */
export function changeLine(change: ChangeEntry, nameOf: (id: string) => string, levelName: (control: string, level: number) => string): ChangeLine {
  const [head = '', ...rest] = change.control.split('.');
  const id = rest.join('.');
  let what: string;
  if (change.kind === 'mode') what = `${AREA_NAMES[id as DecisionArea] ?? id} mode`;
  else if (head === 'depositRate') what = `${nameOf(id)} rate`;
  else if (head === 'loanPricingLevel') what = `${nameOf(id)} pricing`;
  else if (head === 'loanStandardsLevel') what = `${nameOf(id)} standards`;
  else if (head === 'securities' && rest[0] === 'bought') what = `Bought ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'securities' && rest[0] === 'sold') what = `Sold ${nameOf(rest.slice(1).join('.'))}`;
  else what = SETTING_NAMES[change.control] ?? change.control;

  const show = (value: number | string | boolean): string => {
    switch (change.unit) {
      case 'rate':
        return formatPercent(value as number);
      case 'share':
        return formatPercent(value as number, { kind: 'ratio' });
      case 'cents':
        return formatMoney(value as number);
      case 'months':
        return `${String(value)} months`;
      case 'level':
        return levelName(head, value as number);
      case 'flag':
        return value ? 'On' : 'Off';
      case 'text':
        return TEXT_VALUES[String(value)] ?? nameOf(String(value));
    }
  };
  return { what, from: change.from === undefined ? null : show(change.from), to: show(change.to) };
}

export const LOAD_PROBLEMS: Record<LoadFailure | 'gone', string> = {
  notASave: 'This file is not a De Novo save.',
  newerVersion: 'This save was made by a newer version of the game. Update the game to open it.',
  noMigration: 'This save is from a version of the game that can no longer be opened.',
  corrupt: 'This save is damaged and cannot be opened.',
  incompatible: 'This save was made with different game data and cannot be opened here.',
  gone: 'This save is no longer in the browser.',
};
