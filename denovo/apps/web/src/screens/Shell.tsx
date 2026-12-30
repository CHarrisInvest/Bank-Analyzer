import { Introduction, IntroductionButton } from './businesses/Introduction';
import { IssuerSelection } from './corporate/EntityChoice';
import { Briefing, Related } from './corporate/Briefing';
import { savedMonth, saveMonth } from '../figures';
import { homeUi } from '@denovo/config';
import type { AdvanceRequest } from '@denovo/sim';
import { Button, ChevronDownIcon, CountBadge, Delta, Dialog, Menu, MenuCheckboxItem, MenuItem, MenuSeparator, ModeBadge, Seal, cx, formatMoney, formatPercent } from '@denovo/ui';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChangeList } from '../components/ChangeList';
import { TakenOver } from '../components/OtherTab';
import { SignedOrders } from '../components/SignedOrders';
import type { RecapPoint } from '../engine/api';
import { downloadBytes } from '../persist/download';
import { AREA_NAMES, alertText, monthName, STOP_TEXT } from '../labels';
import { SECTIONS, isUnder, sectionOf } from '../sections';
import { useGame } from '../state/game';
import { useIntroduction } from '../state/introduction';
import { usePrefs } from '../state/prefs';
import styles from './Shell.module.css';

const AUTOSAVE_TEXT = { idle: '', saving: 'Saving', saved: 'Saved' } as const;
const ONE_MONTH: AdvanceRequest = { target: { months: 1 }, stopOn: [] };
const APP_NAME = 'De Novo';

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** What a request to play on plays, as its menu says it. */
const playedBy = (request: AdvanceRequest | null, month: string) => (!request ? month : 'until' in request.target ? 'to the quarter end' : request.target.months === 1 ? month : `${String(request.target.months)} months`);
/** A change in a ratio, in percentage points. */
const points = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value * 100).toFixed(1)} pts`;

const RECAP_ROWS: readonly { readonly label: string; readonly pick: (p: RecapPoint) => number; readonly ratio?: true }[] = [
  { label: 'Total assets', pick: (p) => p.totalAssets },
  { label: 'Loans', pick: (p) => p.loans },
  { label: 'Deposits', pick: (p) => p.deposits },
  { label: 'Equity', pick: (p) => p.equity },
  { label: 'Tier 1 leverage ratio', pick: (p) => p.leverageRatio, ratio: true },
];

export function Shell() {
  const shell = useGame((s) => s.shell);
  const session = useGame((s) => s.session);
  const advancing = useGame((s) => s.advancing);
  const switching = useGame((s) => s.switching);
  const taken = useGame((s) => s.taken);
  const broken = useGame((s) => s.broken);
  const lastGood = useGame((s) => s.lastGood);
  const recap = useGame((s) => s.recap);
  const recapUnread = useGame((s) => s.recapUnread);
  const founding = useGame((s) => s.founding);
  const autosave = useGame((s) => s.autosave);
  const pendingDraft = useGame((s) => s.pendingDraft);
  const advance = useGame((s) => s.advance);
  const dismissFounding = useGame((s) => s.dismissFounding);
  const dismissRecap = useGame((s) => s.dismissRecap);
  const answerStop = usePrefs((s) => s.answerStop), setAnswerStop = usePrefs((s) => s.setAnswerStop), stops: AdvanceRequest['stopOn'] = answerStop ? ['redAlert', 'businessAnswer'] : ['redAlert'];
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [changesOpen, setChangesOpen] = useState(false);
  const [closedSeen, setClosedSeen] = useState(false);
  /** A request to play on that is waiting for the player to decide about changes not yet applied. */
  const [held, setHeld] = useState<AdvanceRequest | null>(null);
  /** The same, waiting for the player to say whether to take a file first: the browser does not keep this game. */
  const [unkept, setUnkept] = useState<AdvanceRequest | null>(null);
  /** Playing disables the button that was pressed, which loses the focus: it has it again once the month has closed. */
  const pressed = useRef<HTMLElement | null>(null), more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (advancing) return;
    const button = pressed.current;
    pressed.current = null;
    if (document.activeElement === document.body && !document.querySelector('[role="dialog"]')) button?.focus();
  }, [advancing]);
  const section = sectionOf(pathname);
  const active = shell?.status === 'active' && !taken && !broken;
  const bankName = shell?.bankName;

  /** Plays on, unless the browser has not kept the game: then a file is offered first, once. */
  const play = useCallback(
    (request: AdvanceRequest) => {
      const { autosave, savedId, fileOffered } = useGame.getState();
      if (autosave === 'failed' && savedId === null && !fileOffered) setUnkept(request);
      else void advance(request);
    },
    [advance],
  );
  const afterFile = async (request: AdvanceRequest | null) => {
    setUnkept(null);
    try {
      const { bytes, fileName } = await useGame.getState().exportFile();
      downloadBytes(fileName, bytes);
    } catch (error) {
      useGame.getState().report(`The file could not be made, so the month was not played. ${error instanceof Error ? error.message : ''}`.trim());
      return;
    }
    if (request) void advance(request);
  };

  /** Plays on, unless the screen holds changes that are not in force: then the player is asked first. */
  const requestAdvance = useCallback(
    (request: AdvanceRequest) => {
      const now = useGame.getState();
      if (!now.shell || now.shell.status !== 'active' || now.advancing || now.switching) return;
      if (now.pendingDraft) setHeld(request);
      else play(request);
    },
    [play],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        // Not on a held key, and not behind a dialog, whose own buttons the key belongs to.
        if (event.repeat || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
        event.preventDefault();
        requestAdvance(ONE_MONTH);
        return;
      }
      // By physical key: with Option held, macOS reports a symbol in `key` instead of the digit.
      const digit = event.altKey && !event.ctrlKey && !event.metaKey ? /^Digit([1-9])$/.exec(event.code)?.[1] : undefined;
      if (digit && !document.querySelector('[role="dialog"]')) {
        const target = SECTIONS[Number(digit) - 1]?.tabs[0];
        if (target) {
          event.preventDefault();
          void navigate({ to: target.to as '/play/home' });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestAdvance, navigate]);

  // The Businesses section says what a business is on the first of its pages opened in this browser.
  const visit = useIntroduction((s) => s.visit), told = section?.id === 'businesses';
  useEffect(() => visit(told ? pathname : null), [visit, told, pathname]);

  // The browser tab and its history name the page that is open.
  useEffect(() => {
    if (!bankName) return;
    const tab = section?.tabs.find((t) => isUnder(t, pathname));
    const page = section ? (tab && section.tabs.length > 1 ? `${tab.label}, ${section.label}` : section.label) : '';
    document.querySelector('main nav a[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    document.title = [page, bankName, APP_NAME].filter(Boolean).join(' – ');
    return () => {
      document.title = APP_NAME;
    };
  }, [pathname, section, bankName]);

  if (!shell) return null;

  const status = shell.status === 'removed' ? 'The board removed the CEO.' : advancing
    ? `Playing ${monthName(shell.month)}`
    : recap
      ? recap.months === 1
        ? `${monthName(recap.to)} closed. Net income ${formatMoney(recap.netIncome)}.`
        : `${recap.months} months played, through ${monthName(recap.to)}. ${recap.stoppedBy ? STOP_TEXT[recap.stoppedBy] : ''}`.trim()
      : '';

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.identity}>
          <Seal charter={shell.charterNumber} size={28} />
          <span className={styles.bankName} title={shell.bankName}>
            {shell.bankName}
          </span>
          <span className={styles.month}>{monthName(saveMonth(shell.month, shell.status))}</span>
        </div>
        <dl className={styles.figures}>
          <div>
            <dt>Cash</dt>
            <dd>{formatMoney(shell.cash)}</dd>
          </div>
          <div>
            <dt>Leverage ratio</dt>
            <dd>{shell.leverageRatio === null ? 'After the first month' : formatPercent(shell.leverageRatio, { kind: 'ratio' })}</dd>
          </div>
          <div>
            <dt>{shell.lastMonth ? `Net income, ${monthName(shell.lastMonth.month)}` : 'Net income'}</dt>
            <dd>{shell.lastMonth ? formatMoney(shell.lastMonth.netIncome) : 'After the first month'}</dd>
          </div>
        </dl>
        <div className={styles.actions}>
          <span className={styles.status} role="status" title={status || undefined}>
            {status}
          </span>
          {taken ? (
            <TakenOver />
          ) : autosave === 'failed' || autosave === 'deleted' || autosave === 'unsavable' ? (
            <a href="#/play/settings/saves" className={cx(styles.autosave, styles.autosaveFailed)} role="status">
              {broken ? 'This game cannot go on' : autosave === 'unsavable' ? 'This position cannot be saved' : 'Not saved. Keep a save file'}
            </a>
          ) : (
            <span className={styles.autosave}>{AUTOSAVE_TEXT[autosave]}</span>
          )}
          <Button variant="quiet" onClick={() => setChangesOpen(true)}>
            Changes
            <CountBadge count={shell.changes.length} label={`${counted(shell.changes.length, 'change', 'changes')} last month`} className={cx(styles.count)} />
          </Button>
          <div className={styles.continue}>
            <Button variant="primary" disabled={!active || advancing || switching} onClick={(event) => { pressed.current = event.currentTarget; requestAdvance(ONE_MONTH); }} title={active ? `Play ${monthName(shell.month)} (Ctrl+Enter)` : undefined}>
              Continue
            </Button>
            <Menu
              align="end"
              trigger={<Button ref={more} variant="primary" disabled={!active || advancing || switching} aria-label="More ways to continue" icon={<ChevronDownIcon size={14} />} className={styles.continueMore} />}
            >
              <MenuItem onSelect={() => requestAdvance({ target: { until: 'quarterEnd' }, stopOn: stops })}>Play to the quarter end</MenuItem>
              <MenuItem onSelect={() => requestAdvance({ target: { months: 12 }, stopOn: stops })}>Play 12 months</MenuItem>
              <MenuSeparator />
              <MenuCheckboxItem checked={answerStop} onCheckedChange={setAnswerStop}>
                <span className={styles.stop}>
                  {homeUi.stop.setting}
                  <span className={styles.stopSays}>{homeUi.stop.says}</span>
                </span>
              </MenuCheckboxItem>
            </Menu>
          </div>
        </div>
      </header>

      <nav className={styles.rail} aria-label="Sections">
        <ul>
          {SECTIONS.map((s, i) => {
            const current = s.id === section?.id;
            return (
              <li key={s.id}>
                <a href={`#${s.tabs[0]?.to ?? ''}`} className={cx(styles.railLink, current && styles.railCurrent)} aria-current={current ? 'page' : undefined} title={i < 9 ? `Alt+${i + 1}` : undefined}>
                  <span>{s.label}</span>
                  {s.id === 'home' ? <CountBadge count={shell.alerts.length} label={counted(shell.alerts.length, 'alert', 'alerts')} /> : null}
                  {s.id === 'risk' ? <CountBadge count={shell.findings.open} label={`${counted(shell.findings.open, 'examiners’ finding', 'examiners’ findings')} to meet`} /> : null}
                  {s.area ? <ModeBadge area={AREA_NAMES[s.area]} mode={shell.modes[s.area]} /> : null}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <main className={styles.main}>
        {section ? (
          <div className={styles.heading}>
            <h1>{section.label}</h1>
            {section.tabs.length > 1 ? (
              <nav aria-label={`${section.label} pages`} className={styles.tabs}>
                {section.tabs.map((tab) => (
                  <a key={tab.to} href={`#${tab.to}`} className={cx(styles.tab, isUnder(tab, pathname) && styles.tabCurrent)} aria-current={pathname === tab.to ? 'page' : isUnder(tab, pathname) ? 'true' : undefined}>
                    {tab.label}
                  </a>
                ))}
              </nav>
            ) : null}
            {told ? <IntroductionButton /> : null}
          </div>
        ) : null}
        <Related section={section?.id??""}/>
        <IssuerSelection key={session}>
          <div key={pathname} className={styles.content}>
            {told ? <Introduction /> : null}
            <Outlet />
          </div>
        </IssuerSelection>
      </main>

      <Dialog
        open={changesOpen}
        onOpenChange={setChangesOpen}
        width="wide"
        title={shell.lastMonth ? `Changes in ${monthName(shell.lastMonth.month)}` : 'Changes'}
        description="Every setting that changed and every action taken, and who made it. An order for your businesses signed for the month to come can be withdrawn here until you continue."
        footer={<Button onClick={() => setChangesOpen(false)}>Close</Button>}
      >
        <Briefing />
        {active ? <SignedOrders /> : null}
        <ChangeList changes={shell.changes} emptyText="Nothing has changed yet. After each month, this lists what you, your policies and your department heads changed." />
      </Dialog>

      <Dialog
        open={held !== null}
        onOpenChange={(open) => (open ? undefined : setHeld(null))}
        // The changes may go while the question stands: applied, discarded, or left behind with their screen. It then says no more than that none waits.
        title={pendingDraft ? 'Changes on this screen are not in force' : 'No changes on this screen wait to be applied'}
        description={`${pendingDraft ? `Select ${pendingDraft} to put them in force. ` : ''}Continuing now plays ${playedBy(held, monthName(shell.month))}${pendingDraft ? ', with only what you have applied' : ''}.`}
        width="narrow"
        footer={
          <>
            <Button
              onClick={() => {
                const request = held;
                setHeld(null);
                if (request) play(request);
              }}
            >
              {pendingDraft ? 'Continue anyway' : 'Continue'}
            </Button>
            <Button variant="primary" onClick={() => setHeld(null)}>
              {pendingDraft ? 'Go back to the changes' : 'Go back to the screen'}
            </Button>
          </>
        }
      />

      <Dialog
        open={unkept !== null}
        onOpenChange={(open) => (open ? undefined : setUnkept(null))}
        title="This browser is not keeping your game"
        description={`${lastGood ? `Your last save is of ${savedMonth(lastGood)}. If the page is closed, what came after it is lost.` : 'Without a save there is nothing to come back to if the page is closed.'} Take a save file first, and take one again from Settings as you play. This is asked once.`}
        width="narrow"
        footer={
          <>
            <Button
              onClick={() => {
                const request = unkept;
                useGame.getState().offeredFile();
                setUnkept(null);
                if (request) void advance(request);
              }}
            >
              Play without a file
            </Button>
            <Button variant="primary" onClick={() => void afterFile(unkept)}>
              Download a file and play
            </Button>
          </>
        }
      />

      <Dialog
        open={recapUnread && recap !== null}
        returnTo={more}
        onOpenChange={(open) => (open ? undefined : dismissRecap())}
        title={recap ? `${counted(recap.months, 'month', 'months')} played` : ''}
        description={recap ? `${recap.months > 1 ? `${monthName(recap.from)} to ` : ''}${monthName(recap.to)}. ${recap.stoppedBy ? STOP_TEXT[recap.stoppedBy] : ''}`.trim() : ''}
        footer={
          <Button variant="primary" onClick={dismissRecap}>
            Close
          </Button>
        }
      >
        {recap ? (
          <div className={styles.recap}>
            {recap.answers.length > 0 ? (
              <div>
                <h3>{homeUi.stop.title}</h3>
                <ul className={styles.recapAnswers}>
                  {recap.answers.map((one) => (
                    <li key={`${String(one.id)}${one.what}`}>
                      <span>
                        <strong>{one.name}.</strong> {one.what}.
                      </span>
                      <a href={one.link} onClick={dismissRecap}>
                        {homeUi.waits.go.replace('{name}', one.name)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <table className={styles.recapTable}>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Measure</span>
                  </th>
                  <th scope="col">{recap.start ? 'At the start' : 'At opening'}</th>
                  <th scope="col">At the end</th>
                  <th scope="col">Change</th>
                </tr>
              </thead>
              <tbody>
                {RECAP_ROWS.map((row) => {
                  const end = row.pick(recap.end);
                  const start = recap.start ? row.pick(recap.start) : null;
                  const show = (value: number | null) => (row.ratio ? formatPercent(value, { kind: 'ratio' }) : formatMoney(value));
                  return (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{show(start)}</td>
                      <td>{show(end)}</td>
                      <td>{start === null ? show(null) : <Delta value={end - start} text={row.ratio ? points(end - start) : formatMoney(end - start, { signed: true })} good="none" />}</td>
                    </tr>
                  );
                })}
                <tr>
                  <th scope="row">Net income over the period</th>
                  <td />
                  <td>{formatMoney(recap.netIncome)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
            <p className={styles.recapNote}>
              {recap.automatedChanges > 0
                ? `Your policies and department heads made ${counted(recap.automatedChanges, 'change', 'changes')}. The last month’s are under Changes.`
                : 'Your policies and department heads changed nothing.'}
            </p>
            <div>
              <h3>Alerts</h3>
              {recap.alerts.length > 0 ? (
                <ul className={styles.recapAlerts}>
                  {recap.alerts.map((a, i) => (
                    <li key={i}>
                      <span className={styles.recapWhen}>{monthName(a.when)}</span>
                      {a.says}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.recapNote}>No alerts were raised.</p>
              )}
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={founding}
        onOpenChange={(open) => (open ? undefined : dismissFounding())}
        title={`${shell.bankName} is open`}
        footer={
          <Button variant="primary" onClick={dismissFounding}>
            Begin {monthName(shell.month)}
          </Button>
        }
      >
        <div className={styles.founding}>
          <Seal charter={shell.charterNumber} size={132} label={`Seal of ${shell.bankName}`} />
          <p>
            Congratulations to {shell.bankName} on completing its capital raise and initial customer gathering following the receipt of all necessary approvals. The doors have opened, and now the journey truly
            begins.
          </p>
        </div>
      </Dialog>

      <Dialog
        open={shell.status === 'failed' && !closedSeen && !recapUnread}
        onOpenChange={(open) => (open ? undefined : setClosedSeen(true))}
        title={`${shell.bankName} has been closed`}
        footer={
          <Button
            onClick={() => {
              setClosedSeen(true);
              void navigate({ to: '/play/home' });
            }}
          >
            Read the post-mortem
          </Button>
        }
      >
        <p>
          {shell.failure?.reason === 'liquidity'
            ? 'The bank ran out of cash and could not borrow or sell enough to meet its obligations.'
            : 'The bank stayed critically undercapitalized and its regulator appointed a receiver.'}{' '}
          {shell.failure ? `It closed in ${monthName(shell.failure.month)}.` : ''} Its post-mortem is on Home, and its statements and history remain open to read. A new bank can be founded from the title screen, under Settings.
        </p>
        {shell.alerts.length > 0 ? (
          <ul className={styles.plainList}>
            {shell.alerts.map((a, i) => (
              <li key={i}>{alertText(a)}</li>
            ))}
          </ul>
        ) : null}
      </Dialog>
    </div>
  );
}
