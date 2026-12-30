import { Workspace } from './screens/corporate/Workspace';
import { Reports } from './screens/corporate/Reports';
import { Plan } from './screens/corporate/Plan';
import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import { ProblemDialog } from './components/ProblemDialog';
import { ScreenTrouble } from './components/Trouble';
import { AlcoScreen } from './screens/Alco';
import { CapitalScreen } from './screens/Capital';
import { FailuresScreen, SupervisionScreen } from './screens/IndustryRegulation';
import { ApplicationsScreen } from './screens/risk/Applications';
import { ComplianceProgramsScreen } from './screens/risk/CompliancePrograms';
import { ConcentrationsScreen } from './screens/risk/Concentrations';
import { CraScreen } from './screens/risk/Cra';
import { ExamsScreen } from './screens/risk/Exams';
import { LimitsScreen } from './screens/risk/Limits';
import { RegulatoryStatusScreen } from './screens/risk/RegulatoryStatus';
import { ContingencyScreen } from './screens/Contingency';
import { DelegationScreen } from './screens/Delegation';
import { DepositBetasScreen, DepositCompositionScreen, RateSurveyScreen, UninsuredScreen } from './screens/DepositViews';
import { DepositFeesScreen } from './screens/DepositFees';
import { DepositRatesScreen } from './screens/DepositRates';
import { HedgesScreen } from './screens/Hedges';
import { LiquidityScreen } from './screens/Liquidity';
import { RateRiskScreen } from './screens/RateRisk';
import { TradeTicketScreen } from './screens/TradeTicket';
import { DisplayScreen } from './screens/Display';
import { ActiveBusinessesScreen } from './screens/businesses/ActiveBusinesses';
import { AddOnsScreen } from './screens/businesses/AddOns';
import { BusinessPage } from './screens/businesses/BusinessPage';
import { CatalogScreen } from './screens/businesses/Catalog';
import { HealthScreen } from './screens/businesses/Health';
import { PartnershipsScreen } from './screens/businesses/Partnerships';
import { PerformanceScreen } from './screens/businesses/Performance';
import { StartBusinessScreen } from './screens/businesses/StartBusiness';
import { ConsensusScreen } from './screens/economy/Consensus';
import { DisastersScreen } from './screens/economy/Disasters';
import { FedScreen } from './screens/economy/Fed';
import { NationalScreen } from './screens/economy/National';
import { RatesScreen } from './screens/economy/Rates';
import { RegionalScreen } from './screens/economy/Regional';
import { ForecastScreen } from './screens/Forecast';
import { FundingScreen } from './screens/Funding';
import { HomeScreen } from './screens/Home';
import { CreditQualityScreen } from './screens/CreditQuality';
import { LoanPipelineScreen } from './screens/LoanPipeline';
import { MaterialLoansScreen } from './screens/MaterialLoans';
import { TierAllocationScreen } from './screens/TierAllocation';
import { WorkoutsScreen } from './screens/Workouts';
import { LoanSalesScreen } from './screens/LoanSales';
import { ProgramsScreen } from './screens/Programs';
import { ParticipationsScreen } from './screens/Participations';
import { PortfolioScreen } from './screens/Portfolio';
import { LoanPricingScreen } from './screens/LoanPricing';
import { LoanProductsScreen } from './screens/LoanProducts';
import { BankRunsScreen, CompetitorsScreen, PeersScreen } from './screens/Industry';
import { IndustryBusinessesScreen } from './screens/IndustryBusinesses';
import { MarketsScreen } from './screens/Markets';
import { MarketsMapScreen } from './screens/MarketsMap';
import { CrossSellScreen, SatisfactionScreen, SegmentsScreen } from './screens/customers/CustomerViews';
import { FeesFeaturesScreen } from './screens/customers/FeesFeatures';
import { KpisScreen } from './screens/Kpis';
import { BrandScreen, ResultsScreen } from './screens/marketing/MarketingViews';
import { MarketingOverviewScreen } from './screens/marketing/Overview';
import { BudgetPlannerScreen, CampaignsScreen } from './screens/marketing/Planner';
import { AtmsScreen, FacilitiesScreen } from './screens/network/Facilities';
import { OfficesScreen } from './screens/network/Offices';
import { BoxesScreen } from './screens/network/Boxes';
import { PlannerScreen } from './screens/network/Planner';
import { IncidentsScreen, VendorsScreen } from './screens/operations/OperationsViews';
import { StaffingScreen } from './screens/operations/Staffing';
import { BackOfficeScreen, TechnologyScreen } from './screens/operations/Technology';
import { NewGameScreen } from './screens/new-game/NewGame';
import { SavesScreen } from './screens/Saves';
import { SecuritiesScreen } from './screens/Securities';
import { Shell } from './screens/Shell';
import { StatementScreen } from './screens/Statement';
import { TitleScreen } from './screens/Title';
import { useGame } from './state/game';

const root = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <ProblemDialog />
    </>
  ),
});
const at = <P extends string>(path: P, component: () => JSX.Element | null) => createRoute({ getParentRoute: () => root, path, component });

const title = at('/', TitleScreen);
const newGame = at('/new', NewGameScreen);
const play = createRoute({
  getParentRoute: () => root,
  path: '/play',
  component: Shell,
  // Nothing under /play makes sense without a game: a reload or a pasted link goes to the title screen.
  beforeLoad: () => {
    if (!useGame.getState().shell) throw redirect({ to: '/' });
  },
});
const under = <P extends string>(path: P, component: () => JSX.Element | null) => createRoute({ getParentRoute: () => play, path, component });

const playIndex = createRoute({
  getParentRoute: () => play,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/play/home' });
  },
});

const routeTree = root.addChildren([
  title,
  newGame,
  play.addChildren([
    playIndex,
    under('home', HomeScreen),
    under('bank/balance-sheet', () => <StatementScreen kind="balanceSheet" />),
    under('bank/income-statement', () => <StatementScreen kind="incomeStatement" />),
    under('lending/products', LoanProductsScreen),
    under('lending/pricing', LoanPricingScreen),
    under('lending/tiers', TierAllocationScreen),
    under('lending/pipeline', LoanPipelineScreen),
    under('lending/portfolio', PortfolioScreen),
    under('lending/credit-quality', CreditQualityScreen),
    under('lending/material-loans', MaterialLoansScreen),
    under('lending/workouts', WorkoutsScreen),
    under('lending/sales', LoanSalesScreen),
    under('lending/programs', ProgramsScreen),
    under('lending/participations', ParticipationsScreen),
    under('bank/capital', CapitalScreen),
    under('bank/liquidity', LiquidityScreen),
    under('bank/kpis', KpisScreen),
    under('deposits/rates', DepositRatesScreen),
    under('deposits/survey', RateSurveyScreen),
    under('deposits/composition', DepositCompositionScreen),
    under('deposits/betas', DepositBetasScreen),
    under('deposits/uninsured', UninsuredScreen),
    under('deposits/fees', DepositFeesScreen),
    under('treasury/securities', SecuritiesScreen),
    under('treasury/trade', TradeTicketScreen),
    under('treasury/rate-risk', RateRiskScreen),
    under('treasury/hedges', HedgesScreen),
    under('treasury/funding', FundingScreen),
    under('treasury/contingency', ContingencyScreen),
    under('treasury/alco', AlcoScreen),
    under('businesses/catalog', CatalogScreen),
    under('businesses/active', ActiveBusinessesScreen),
    under('businesses/add-ons', AddOnsScreen),
    under('businesses/partnerships', PartnershipsScreen),
    under('businesses/performance', PerformanceScreen),
    under('businesses/health', HealthScreen),
    under('businesses/line/$id', BusinessPage),
    under('businesses/start/$line', StartBusinessScreen),
    under('economy/national', NationalScreen),
    under('economy/rates', RatesScreen),
    under('economy/consensus', ConsensusScreen),
    under('economy/fed', FedScreen),
    under('economy/regional', RegionalScreen),
    under('economy/disasters', DisastersScreen),
    under('network/offices', OfficesScreen),
    under('network/planner', PlannerScreen),
    under('network/facilities', FacilitiesScreen),
    under('network/atms', AtmsScreen),
    under('network/boxes', BoxesScreen),
    under('marketing/overview', MarketingOverviewScreen),
    under('marketing/planner', BudgetPlannerScreen),
    under('marketing/campaigns', CampaignsScreen),
    under('marketing/brand', BrandScreen),
    under('marketing/results', ResultsScreen),
    under('customers/satisfaction', SatisfactionScreen),
    under('customers/segments', SegmentsScreen),
    under('customers/cross-sell', CrossSellScreen),
    under('customers/fees', FeesFeaturesScreen),
    under('operations/staffing', StaffingScreen),
    under('operations/technology', TechnologyScreen),
    under('operations/back-office', BackOfficeScreen),
    under('operations/vendors', VendorsScreen),
    under('operations/incidents', IncidentsScreen),
    under('risk/status', RegulatoryStatusScreen),
    under('risk/exams', ExamsScreen),
    under('risk/limits', LimitsScreen),
    under('risk/concentrations', ConcentrationsScreen),
    under('risk/cra', CraScreen),
    under('risk/compliance', ComplianceProgramsScreen),
    under('risk/applications', ApplicationsScreen),
    under('markets/map', MarketsMapScreen),
    under('markets/list', MarketsScreen),
    under('industry/competitors', CompetitorsScreen),
    under('industry/peers', PeersScreen),
    under('industry/businesses', IndustryBusinessesScreen),
    under('industry/runs', BankRunsScreen),
    under('industry/failures', FailuresScreen),
    under('industry/supervision', SupervisionScreen),
    under('corporate/structure', () => <Workspace tab="structure" />),
    under('corporate/capital', () => <Workspace tab="capital" />),
    under('corporate/stock', () => <Workspace tab="stock" />),
    under('corporate/dividends', () => <Workspace tab="dividends" />),
    under('corporate/debt', () => <Workspace tab="debt" />),
    under('corporate/ratings', () => <Workspace tab="ratings" />),
    under('corporate/board', () => <Workspace tab="board" />),
    under('corporate/guidance', () => <Workspace tab="guidance" />),
    under('reports/statements', Reports),
    under('plan/forecast', ForecastScreen),
    under('plan/capital', Plan),
    under('delegation', DelegationScreen),
    under('settings/saves', SavesScreen),
    under('settings/display', DisplayScreen),
  ]),
]);

// Each screen has a boundary of its own: one that fails takes neither the shell nor the way to a save file with it.
// Hash URLs work on any static host without server rewrites.
export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: false, defaultErrorComponent: ScreenTrouble });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
