/**
 * Where each of the catalog's 42 lines (12 §3) stands at the other banks: a business of its own family, a book of loans, or the rest of what they filed,
 * with the reason; and which of the player's lines it is (Stage 34, B7; STATUS, items 55, 80 and 87). One row for each, no line of the player's left out or
 * in two, and no filed dollar in two homes. The five families are the other session's (`industry/businesses.json`): where its table is here, the two agree.
 */
import * as config from '@denovo/config';
import { authority, industryConfig as books } from '@denovo/config';
import { expect, it } from 'vitest';

type Family = 'accounts' | 'trust' | 'brokerageInsurance' | 'mortgageBanking' | 'trading';
/** `rest`: inside a filed line that names several businesses, which grows with the bank's assets as filed. `outside`: no filing of a bank shows it. */
type Home = { family: Family } | { books: string[] } | { rest: string } | { outside: string };
const COLUMNS: Record<Family, string> = { accounts: 'incServiceCharges', trust: 'incFiduciary', brokerageInsurance: 'incBrokerageInsurance', mortgageBanking: 'incMortgageBanking', trading: 'incTrading' };
const OTHER = 'incOtherNoninterest';
const property = ['creOwnerOccupied', 'creOffice', 'creRetail', 'creIndustrial', 'creHotel', 'creOther'];

/** Line, its home, and the player's lines that it is; none where the game has it without a business to launch, or not at all. */
const TABLE: readonly [number, Home, string[]][] = [
  [1, { family: 'accounts' }, []],
  [2, { family: 'accounts' }, []],
  [3, { family: 'accounts' }, ['treasury', 'lockbox', 'achOrigin', 'remoteCapture', 'positivePay', 'domesticWire', 'internationalWire', 'reconciliation', 'sweep', 'integratedPayables']],
  [4, { rest: 'one figure with card and program fees' }, ['merchant', 'merchantSub', 'merchantCompany']],
  [5, { rest: 'a share of revenue, not told apart from other card income' }, ['agentCards']],
  [6, { books: ['card'] }, ['ownCards']],
  [7, { books: ['auto', 'personal'] }, []],
  [8, { books: ['auto'] }, []],
  [9, { books: ['mortgage', 'homeEquity'] }, []],
  [10, { family: 'mortgageBanking' }, ['mortgage', 'mortgageOffice']],
  [11, { family: 'mortgageBanking' }, ['servicing', 'servicingOffice']],
  [12, { family: 'mortgageBanking' }, []],
  [13, { books: ['mortgageWarehouse'] }, ['warehouse_lending']],
  [14, { books: ['ci', ...property, 'multifamily', 'construction1to4', 'landDevelopment'] }, []],
  [15, { books: ['ci', 'creOwnerOccupied'] }, ['sba']],
  [16, { books: ['farmland', 'agProduction'] }, []],
  [17, { books: ['ci'] }, ['abl']],
  [18, { books: ['leases'] }, ['equipment', 'leasingCompany', 'leasing']],
  [19, { books: ['fundFinance', 'otherNonbankFinancial'] }, ['fund_finance']],
  [20, { rest: 'agents’ fees, with every other fee that has no line' }, ['syndications']],
  [21, { rest: 'filed with other fees or with trading, at the bank’s choice' }, ['customerSwaps', 'swapOffice']],
  [22, { books: ['municipal'] }, []],
  [23, { rest: 'fees of banks that serve banks; their loans stand in the book for other loans' }, ['correspondent_banking']],
  [24, { family: 'trust' }, ['trust', 'estate', 'custody', 'institutional', 'retirement', 'collective']],
  [25, { family: 'trust' }, ['privateBanking', 'ria', 'advisory']],
  [26, { family: 'brokerageInsurance' }, ['networking']],
  [27, { family: 'brokerageInsurance' }, ['brokerDealer']],
  [28, { family: 'brokerageInsurance' }, []],
  [29, { family: 'brokerageInsurance' }, ['protection']],
  [30, { family: 'brokerageInsurance' }, ['limitedAgency', 'agency', 'localAgency']],
  [31, { outside: 'an insurer is a company beside the bank, and files elsewhere' }, ['insurer']],
  [32, { outside: 'a dealer beside the bank files elsewhere' }, ['investmentBank']],
  [33, { rest: 'filed with other securities fees and trading; no column says who is registered' }, ['muniDealer', 'muniDealerCompany']],
  [34, { rest: 'gains and servicing inside other lines' }, ['securitization', 'securitizationOffice']],
  [35, { rest: 'program fees, with card and other fees' }, ['baas_sponsor']],
  [36, { rest: 'card and custody fees, with every other' }, ['prepaid_payroll', 'hsa_custodian']],
  // Item 55: nothing is taken from the offers the player sees, and no demand is counted twice.
  [37, { outside: 'no column shows a community investment: it is within other assets' }, ['communityDesk', 'cdc', 'cdcCompany']],
  // Item 80: the player's company closes its own bank's loans, so nobody else's files are taken.
  [38, { rest: 'what a bank earned on closings has no line of its own' }, ['settlement', 'title']],
  [39, { outside: 'no column, and the game has no such line' }, []],
  // Item 87: the player's clients are banks outside the game, so no bank in it saves a cost or loses a client.
  [40, { outside: 'no filing says who runs or buys the service' }, ['processing']],
  [41, { rest: 'earnings on policies, with every other' }, []],
  [42, { rest: 'box rent, checks and surcharges, with every other' }, []],
];

it('gives each of the 42 lines one home at the other banks, and each of the player’s lines one row', () => {
  expect(TABLE.map(([id]) => id)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
  const mine = TABLE.flatMap(([, , ids]) => ids);
  expect(new Set(mine).size).toBe(mine.length);
  expect(mine.toSorted()).toEqual(authority.profiles.map((p) => p.id).toSorted());
  // Where a line's power is a catalog number in the authority table, it is this one.
  for (const p of authority.profiles) { const n = /^(\d+)\./.exec(p.note)?.[1]; if (n) expect(TABLE.find(([, , ids]) => ids.includes(p.id))?.[0], p.id).toBe(Number(n)); }
});

it('leaves no filed fee without a home, nor in two', () => {
  const families = [...new Set(TABLE.flatMap(([, home]) => ('family' in home ? [home.family] : [])))];
  // Trading is filed and no line of the catalog: customers' swaps and dealers' bonds are in it untold.
  expect(families.toSorted()).toEqual(['accounts', 'brokerageInsurance', 'mortgageBanking', 'trust']);
  const homes = [...Object.values(COLUMNS), OTHER];
  expect(new Set(homes).size).toBe(homes.length);
  expect(homes.toSorted()).toEqual([...books.income.noninterestIncome].toSorted());
});

it('names a book that is there for every line that is lending, and no book without a line', () => {
  const named = TABLE.flatMap(([, home]) => ('books' in home ? home.books : [])), known = Object.keys(books.books);
  expect(named.filter((id) => !known.includes(id))).toEqual([]);
  // Lines on securities, loans to other banks with those that fit no kind, and loans abroad: as filed, and no line of the catalog by itself.
  expect(known.filter((id) => !named.includes(id))).toEqual(['securitiesBased', 'otherLoans', 'foreignOffice']);
});

it('agrees with the families the other banks’ businesses are built from, once both are in the game', () => {
  const theirs = (config as unknown as { industryBusinessesConfig?: { families: Record<string, { column: string }>; catalog: { id: number; family: string | null }[] } }).industryBusinessesConfig;
  if (!theirs) return;
  expect(theirs.catalog.map((row) => [row.id, row.family])).toEqual(TABLE.map(([id, home]) => [id, 'family' in home ? home.family : null]));
  expect(Object.fromEntries(Object.entries(theirs.families).map(([id, x]) => [id, x.column]))).toEqual(COLUMNS);
});
