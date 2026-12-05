import { Button, ChevronDownIcon, CountBadge, Dialog, Menu, MenuItem, ModeBadge, Seal, cx, formatMoney, formatPercent } from '@denovo/ui';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ChangeList } from '../components/ChangeList';
import { alertText, monthName, monthShort, STOP_TEXT } from '../labels';
import { SECTIONS, sectionOf } from '../sections';
import { useGame } from '../state/game';
import styles from './Shell.module.css';

const AUTOSAVE_TEXT = { idle: '', saving: 'Saving', saved: 'Saved', failed: 'Autosave failed' } as const;

export function Shell() {
  const shell = useGame((s) => s.shell);
  const advancing = useGame((s) => s.advancing);
  const recap = useGame((s) => s.recap);
  const founding = useGame((s) => s.founding);
  const autosave = useGame((s) => s.autosave);
  const problem = useGame((s) => s.problem);
  const advance = useGame((s) => s.advance);
  const dismissFounding = useGame((s) => s.dismissFounding);
  const dismissProblem = useGame((s) => s.dismissProblem);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [changesOpen, setChangesOpen] = useState(false);
  const [closedSeen, setClosedSeen] = useState(false);
  const section = sectionOf(pathname);
  const active = shell?.status === 'active';

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        void advance({ target: { months: 1 }, stopOn: [] });
        return;
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey && /^[1-9]$/.test(event.key)) {
        const target = SECTIONS[Number(event.key) - 1]?.tabs[0];
        if (target) {
          event.preventDefault();
          void navigate({ to: target.to as '/play/home' });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, navigate]);

  if (!shell) return null;

  const status = advancing
    ? `Playing ${monthName(shell.month)}`
    : recap
      ? recap.months === 1
        ? `${monthName(recap.to)} closed. Net income ${formatMoney(recap.netIncome, { accounting: true })}.`
        : `${recap.months} months played, through ${monthName(recap.to)}. ${recap.stoppedBy ? STOP_TEXT[recap.stoppedBy] : ''}`.trim()
      : '';

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.identity}>
          <Seal charter={shell.charterNumber} size={28} />
          <span className={styles.bankName}>{shell.bankName}</span>
          <span className={styles.month}>{monthName(shell.month)}</span>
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
            <dt>{shell.lastMonth ? `Net income, ${monthShort(shell.lastMonth.month)}` : 'Net income'}</dt>
            <dd>{shell.lastMonth ? formatMoney(shell.lastMonth.netIncome, { accounting: true }) : 'After the first month'}</dd>
          </div>
        </dl>
        <div className={styles.actions}>
          <span className={styles.status} role="status">
            {status}
          </span>
          <span className={cx(styles.autosave, autosave === 'failed' && styles.autosaveFailed)}>{AUTOSAVE_TEXT[autosave]}</span>
          <Button variant="quiet" onClick={() => setChangesOpen(true)}>
            Changes
            <CountBadge count={shell.changes.length} label={`${shell.changes.length} changes last month`} className={cx(styles.count)} />
          </Button>
          <div className={styles.continue}>
            <Button variant="primary" disabled={!active || advancing} onClick={() => void advance({ target: { months: 1 }, stopOn: [] })} title={active ? `Play ${monthName(shell.month)} (Ctrl+Enter)` : undefined}>
              Continue
            </Button>
            <Menu
              align="end"
              trigger={<Button variant="primary" disabled={!active || advancing} aria-label="More ways to continue" icon={<ChevronDownIcon size={14} />} className={styles.continueMore} />}
            >
              <MenuItem onSelect={() => void advance({ target: { until: 'quarterEnd' }, stopOn: ['redAlert'] })}>Play to the quarter end</MenuItem>
              <MenuItem onSelect={() => void advance({ target: { months: 12 }, stopOn: ['redAlert'] })}>Play 12 months</MenuItem>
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
                  {s.id === 'home' ? <CountBadge count={shell.alerts.length} label={`${shell.alerts.length} alerts`} /> : null}
                  {s.area ? <ModeBadge mode={shell.modes[s.area]} /> : null}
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
                  <a key={tab.to} href={`#${tab.to}`} className={cx(styles.tab, pathname === tab.to && styles.tabCurrent)} aria-current={pathname === tab.to ? 'page' : undefined}>
                    {tab.label}
                  </a>
                ))}
              </nav>
            ) : null}
          </div>
        ) : null}
        <div className={styles.content}>
          <Outlet />
        </div>
      </main>

      <Dialog
        open={changesOpen}
        onOpenChange={setChangesOpen}
        title={shell.lastMonth ? `Changes in ${monthName(shell.lastMonth.month)}` : 'Changes'}
        description="Every setting that changed and every action taken, and who made it."
        footer={<Button onClick={() => setChangesOpen(false)}>Close</Button>}
      >
        <ChangeList changes={shell.changes} emptyText="Nothing has changed yet. After each month, this lists what you, your policies and your department heads changed." />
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
        open={shell.status === 'failed' && !closedSeen}
        onOpenChange={(open) => (open ? undefined : setClosedSeen(true))}
        title={`${shell.bankName} has been closed`}
        footer={<Button onClick={() => setClosedSeen(true)}>Review the bank's records</Button>}
      >
        <p>
          {shell.failure?.reason === 'liquidity'
            ? 'The bank ran out of cash and could not borrow or sell enough to meet its obligations.'
            : 'The bank stayed critically undercapitalized and its regulator appointed a receiver.'}{' '}
          {shell.failure ? `It closed in ${monthName(shell.failure.month)}.` : ''} The statements and history remain open to read. A new bank can be founded from the title screen, under Settings.
        </p>
        {shell.alerts.length > 0 ? (
          <ul className={styles.plainList}>
            {shell.alerts.map((a, i) => (
              <li key={i}>{alertText(a)}</li>
            ))}
          </ul>
        ) : null}
      </Dialog>

      <Dialog open={problem !== null} onOpenChange={(open) => (open ? undefined : dismissProblem())} title="Something went wrong" footer={<Button onClick={dismissProblem}>Close</Button>}>
        <p>{problem}</p>
      </Dialog>
    </div>
  );
}
