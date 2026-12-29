/** Local inputs for the live four-limit examples. No change to the shared county or industry fixtures. */
import type { GameState } from '../src/index';
import type { Catalog } from '../src/bank/catalog';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';

/** Three more reporting banks with independent books. Their head offices take no
 * local deposits in these markets. The markets place their lending remotely.
 * Each has $2.1B of assets, $1.8B of deposits and $280M of equity. At filing mix
 * its $1B C&I book gives $12.5M of quarterly appetite before the ticket cap. */
export function participantIndustry() {
  const members = ['Elm', 'Fir', 'Grove'].map((name) => ({
    name: name + ' Commercial Bank',
    values: {
      filed: 1, incQuarters: 4, peerGroup: 1, standardsLevel: 3, depositCost: 0.02, loanGrowth: 0.04, depositGrowth: 0.04,
      cash: 200e6, secTreasuryAgency: 100e6, loanCi: 1000e6, loanMortgage: 700e6, loanAuto: 100e6,
      allowance: 20e6, premises: 12e6, otherAssets: 8e6,
      depNoninterest: 400e6, depInterestChecking: 300e6, depMoneyMarket: 500e6, depSavings: 200e6,
      depTimeSmall: 300e6, depTimeLarge: 100e6, otherLiabilities: 20e6, commonStock: 150e6,
      yieldResidential: 0.06, yieldCi: 0.075, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.065,
      yieldCard: 0.13, yieldOtherLoans: 0.066,
      incLoans: 125e6, incSecurities: 4e6, incBalances: 7e6, incServiceCharges: 7e6,
      expTransaction: 4e6, expSavings: 16e6, expTime: 16e6, expProvision: 8e6, expSalaries: 36e6,
      expOtherNoninterest: 16e6, expTaxes: 12e6, incNetIncome: 35e6, divCommon: 14e6, incAverageAssets: 2100e6,
      employees: 320, chargeOffMortgage: 0.001, chargeOffCi: 0.006, chargeOffAuto: 0.008,
      seasonCiQ4to7: 1, seasonMortgageQ20plus: 1, seasonAutoQ2to3: 1, secRepriceYears3: 1,
    },
  }));
  const assets = industryFixture({ banks: [...FIXTURE_BANKS, ...members] });
  for (const bank of assets.banks.banks) if (bank.id >= FIXTURE_BANKS.length) bank.hqCounty = bank.id - FIXTURE_BANKS.length;
  for (const group of assets.seeds.meta.peerGroups) if (group.minAssets === 1e9) group.banks += members.length;
  return assets;
}

/** A fixed C&I pipeline locked when five-year Treasuries were at 6.75%.
 * Keep the original borrower mix, spreads, risk, volumes and closing dates.
 * New applications have a month to run and are priced by the game as usual. */
export function lockTermPipeline(c: Catalog, s: GameState, product: number) {
  const pipe = s.bank.loans.pipeline;
  for (let tier = 0; tier < c.tiers; tier++) {
    const base = (product * c.tiers + tier) * c.pipelineSlots;
    for (let k = 0; k < c.pipelineSlots; k++) {
      const i = base + k;
      if (Number(pipe.volume[i]) > 0 && (k <= 1 || k >= c.pipelineDue)) {
        pipe.coupon[i] = 0.0675 + Number(pipe.spread[i]);
      }
    }
  }
}
