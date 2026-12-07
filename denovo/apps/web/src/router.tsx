import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import { ProblemDialog } from './components/ProblemDialog';
import { DelegationScreen } from './screens/Delegation';
import { DepositRatesScreen } from './screens/DepositRates';
import { DisplayScreen } from './screens/Display';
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
import { CompetitorsScreen, PeersScreen } from './screens/Industry';
import { MarketsScreen } from './screens/Markets';
import { MarketsMapScreen } from './screens/MarketsMap';
import { NetworkScreen } from './screens/Network';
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
    under('deposits/rates', DepositRatesScreen),
    under('treasury/securities', SecuritiesScreen),
    under('treasury/funding', FundingScreen),
    under('economy/national', NationalScreen),
    under('economy/rates', RatesScreen),
    under('economy/consensus', ConsensusScreen),
    under('economy/fed', FedScreen),
    under('economy/regional', RegionalScreen),
    under('economy/disasters', DisastersScreen),
    under('network/offices', NetworkScreen),
    under('markets/map', MarketsMapScreen),
    under('markets/list', MarketsScreen),
    under('industry/competitors', CompetitorsScreen),
    under('industry/peers', PeersScreen),
    under('plan/forecast', ForecastScreen),
    under('delegation', DelegationScreen),
    under('settings/saves', SavesScreen),
    under('settings/display', DisplayScreen),
  ]),
]);

// Hash URLs work on any static host without server rewrites.
export const router = createRouter({ routeTree, history: createHashHistory(), defaultPreload: false });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
