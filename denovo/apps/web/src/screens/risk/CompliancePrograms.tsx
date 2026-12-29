import { TableScroll } from '../../components/TableScroll';
import { COMPLIANCE_PROGRAMS, complianceConfig, policiesConfig, type ComplianceProgram, type ControlMode } from '@denovo/config';
import type { ComplianceView, DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, TextField, cx, formatMoney, formatShareSet } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { ModeControl } from '../../components/ModeControl';
import { NOTED } from '../../components/noted';
import { NumberField, asPercent, asReckoned, heldShare, readPercent } from '../../components/NumberField';
import { PolicyPanel, RuleStatus } from '../../components/PolicyPanel';
import { SetAll } from '../../components/SetAll';
import { monthNameAt, share } from '../../figures';
import { PROGRAM_NAMES } from '../../labels';
import { useGame } from '../../state/game';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../../state/use-decision';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

const TOPICS = {
  mode: 'Who decides compliance',
  complianceProgram: 'A compliance program’s level',
  complianceRule: 'The compliance rule',
} as const;

/** A program as a row names it. */
export const PROGRAM_LABELS: Record<ComplianceProgram, string> = { bsaAml: 'BSA/AML', consumer: 'Consumer compliance', itCyber: 'IT and cybersecurity', thirdParty: 'Third-party risk', privacy: 'Privacy' };
/** What each program covers. */
const PROGRAM_COVERS: Record<ComplianceProgram, string> = {
  bsaAml: 'Due diligence and suspicious activity',
  consumer: 'Fair lending, disclosures, complaints',
  itCyber: 'Systems, security, recovery',
  thirdParty: 'Partners, vendors and what partners send',
  privacy: 'Customers’ information',
};

type Rule = DecisionsView['policies']['compliance']['rule'];

interface Draft {
  readonly mode: ControlMode | null;
  /** By program: the level as typed, in percent of the standard. */
  readonly levels: Readonly<Partial<Record<ComplianceProgram, string>>>;
  readonly rule: Partial<Pick<Rule, 'restorePrograms' | 'coverPartners'>>;
  readonly most: string | null;
}
const EMPTY: Draft = { mode: null, levels: {}, rule: {}, most: null };

const { lowest, highest, standard } = complianceConfig.level;
const range = { min: lowest * 100, max: highest * 100 };

function Editor({ view, decisions }: { readonly view: ComplianceView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'complianceProgram');
  const who = useWhoDecides('compliance', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.compliance;
  // Taken back by hand, the programs start from the levels in force, not from where the player left them (26 §1: no reset).
  const baseOf = (id: ComplianceProgram) => (who.takenBack ? policy.programs[id].inForce : policy.programs[id].own);
  const textOf = (id: ComplianceProgram) => draft.levels[id] ?? asReckoned(baseOf(id) * 100);
  const levelOf = (id: ComplianceProgram) => heldShare(readPercent(textOf(id), range), baseOf(id));
  const bad = mode === 'delegated' ? undefined : COMPLIANCE_PROGRAMS.find((id) => levelOf(id) === null);
  const rule: Rule = { ...policy.rule, ...draft.rule };
  const mostText = draft.most ?? asPercent(policy.rule.most);
  const most = readPercent(mostText, { min: standard * 100, max: highest * 100 });
  const mostError = mode === 'policy' && most === null ? `Enter the most the rule may run a program at, from ${asPercent(standard)}% to ${asPercent(highest)}% of the standard.` : undefined;
  const problem = bad ? `${PROGRAM_LABELS[bad]}: enter a level from ${asPercent(lowest)}% to ${asPercent(highest)}% of what the bank’s size and complexity call for.` : (mostError ?? null);

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & { compliancePrograms?: Partial<Record<ComplianceProgram, number>>; compliancePolicy?: Partial<Rule> } = { ...who.patch };
    if (mode !== 'delegated') {
      // Taken back, every level is sent as shown, so that what is in force is what the screen shows.
      const changed = Object.fromEntries(
        COMPLIANCE_PROGRAMS.flatMap((id) => {
          const value = levelOf(id);
          return value !== null && (who.takenBack || Math.abs(value - policy.programs[id].own) > 1e-9) ? [[id, value]] : [];
        }),
      );
      if (Object.keys(changed).length > 0) next.compliancePrograms = changed;
    }
    if (mode === 'policy') {
      const changed: Partial<Rule> = {
        ...(rule.restorePrograms !== policy.rule.restorePrograms ? { restorePrograms: rule.restorePrograms } : {}),
        ...(rule.coverPartners !== policy.rule.coverPartners ? { coverPartners: rule.coverPartners } : {}),
        ...(most !== null && Math.abs(most - policy.rule.most) > 1e-9 ? { most } : {}),
      };
      if (Object.keys(changed).length > 0) next.compliancePolicy = changed;
    }
    return Object.keys(next).length > 0 ? next : null;
    // `levelOf` reads the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, who.patch, policy]);
  const decision = useDecision(patch, reset, { problem });

  const modeNotes: Record<ControlMode, string> = {
    manual: 'Each program runs at the level you set, and nothing raises it. A program that stands under the standard raises the odds of a finding and, well under it, of a civil money penalty.',
    policy: `Each program starts from the level you set. Your rule raises a program that stands under the standard to ${share(policies.restoreLevel)} until it stands there again, and third-party risk to what lending through partners calls for, to no more than the most you allow.`,
    delegated: `The compliance officer runs every program at the standard, raises one that stands under it to ${share(policies.restoreLevel)} until it recovers, keeps third-party risk equal to lending through partners, and keeps outreach and community development at the standard.`,
  };
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const byProgram = new Map(view.programs.map((program) => [program.id, program]));
  const raised = COMPLIANCE_PROGRAMS.filter((id) => policy.programs[id].call !== 'none');
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : raised.length > 0
        ? `For the coming month the rule raises ${raised.map((id) => `${PROGRAM_NAMES[id] ?? id} to ${formatShareSet(policy.programs[id].inForce)} (${policy.programs[id].call === 'partners' ? 'to cover lending through partners' : 'it stands under the standard'})`).join(', and ')}.`
        : 'Every program stands at the standard or above, and lending through partners is covered: the rule raises nothing for the coming month.';

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set compliance programs">
      <Panel title="Compliance, all programs">
        <Figures className={NOTED}>
          <Figure label="What the bank’s size and complexity call for, a year" value={formatMoney(view.totals.need)} />
          <Figure label="What the programs cost a year at their levels" value={formatMoney(view.totals.cost)}>
            <span>{view.totals.cost > view.totals.need + 0.5 ? `${formatMoney(view.totals.cost - view.totals.need)} over the standard` : view.totals.cost < view.totals.need - 0.5 ? `${formatMoney(view.totals.need - view.totals.cost)} under the standard` : 'At the standard'}</span>
          </Figure>
          <Figure label="Lending through partners over the last year" value={formatMoney(view.partners.lentYear)}>
            <span>{view.partners.programs > 0 ? `${String(view.partners.programs)} partner ${view.partners.programs === 1 ? 'program' : 'programs'}; third-party risk oversees ${formatMoney(view.partners.overseen)}${view.partners.within ? '' : ', less than is sent'}` : 'No partner programs'}</span>
          </Figure>
          <Figure label="Civil money penalties assessed and not yet paid" value={formatMoney(view.penaltiesDue)} />
        </Figures>
      </Panel>

      <ModeControl saved={who.saved} area="compliance" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your compliance rule">
        <div className={table.stack} onFocus={() => setTopic('complianceRule')}>
          <Checkbox checked={rule.restorePrograms} onCheckedChange={(checked) => setDraft((d) => ({ ...d, rule: { ...d.rule, restorePrograms: checked } }))} label={`Raise a program that stands under the standard to ${share(policy.restoreLevel)} until it stands there again`} />
          <Checkbox checked={rule.coverPartners} onCheckedChange={(checked) => setDraft((d) => ({ ...d, rule: { ...d.rule, coverPartners: checked } }))} label="Raise third-party risk to what lending through partners calls for" />
          <div className={table.fields}>
            <NumberField label="The most the rule runs a program at" hint="Of the standard. The rule raises a program no further, whatever it calls for." error={mostError} suffix="%" value={mostText} onChange={(text) => setDraft((d) => ({ ...d, most: text }))} />
          </div>
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel
        title="The programs"
        flush
        actions={
          mode !== 'delegated' ? (
            <div className={table.bulk}>
              <SetAll
                label="Set the level of every compliance program"
                placeholder="Set every program"
                options={[0.75, 1, 1.25, 1.5].map((level) => ({ value: String(level), label: `${share(level)} of the standard` }))}
                onSet={(value) => setDraft((d) => ({ ...d, levels: Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, asPercent(Number(value))])) }))}
              />
            </div>
          ) : undefined
        }
      >
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col" className={table.num}>
                  Level, of the standard
                </th>
                <th scope="col" className={table.num}>
                  Where it stands
                </th>
                <th scope="col" className={table.num}>
                  Calls for, a year
                </th>
                <th scope="col" className={table.num}>
                  Costs, a year
                </th>
                <th scope="col" className={table.num}>
                  Odds of a finding
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPLIANCE_PROGRAMS.map((id) => {
                const program = byProgram.get(id);
                const entry = policy.programs[id];
                if (!program) return null;
                const invalid = mode !== 'delegated' && levelOf(id) === null;
                return (
                  <tr key={id}>
                    <th scope="row" className={table.lead}>
                      {PROGRAM_LABELS[id]}
                      <div className={table.under}>{PROGRAM_COVERS[id]}</div>
                    </th>
                    <td className={cx(table.num, table.figure)} onFocus={() => setTopic('complianceProgram')}>
                      {mode === 'delegated' ? (
                        <span>{formatShareSet(entry.inForce)}</span>
                      ) : (
                        <TextField numeric inputMode="decimal" suffix="%" className={table.bulkInput} aria-label={`${PROGRAM_LABELS[id]}: level, percent of the standard`} aria-invalid={invalid ? true : undefined} value={textOf(id)} onChange={(e) => setDraft((d) => ({ ...d, levels: { ...d.levels, [id]: e.target.value } }))} />
                      )}
                      <span className={table.under}>{mode === 'delegated' ? 'Set by the compliance officer' : who.inForce && entry.call !== 'none' ? `The rule runs it at ${formatShareSet(entry.inForce)}` : 'In force as set'}</span>
                    </td>
                    <td className={cx(table.num, table.figure, program.strength < standard - 0.005 && table.outside)}>
                      {share(program.strength)}
                      <span className={table.under}>{program.penaltyRisk ? 'Risks a penalty' : program.strength < standard - 0.005 ? 'Under the standard' : 'At the standard'}</span>
                    </td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(program.need)}
                      {program.fromPartners > 0.5 ? <span className={table.under}>{`${formatMoney(program.fromPartners)} of it for partners`}</span> : null}
                    </td>
                    <td className={table.num}>{formatMoney(program.cost)}</td>
                    <td className={table.num}>{share(program.findingOdds)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          A program’s level is what is spent on it, as a share of what the bank’s size and complexity call for. Where it stands moves {share(complianceConfig.buildPace)} of the way to its level each month, so spending more takes months to show. Examiners find a weakness the more often the
          lower a program stands; one that stands under {share(complianceConfig.penalties.below)} risks a civil money penalty with the report (about {formatMoney(view.programs[0]?.penalty ?? 0)} at today’s size), and a finding on it is met after {String(complianceConfig.remediation.months)} months at the standard.
        </p>
      </Panel>

      <Panel title="Civil money penalties">
        {view.penalties.length > 0 ? (
          <div className={styles.page}>
            <Figures className={NOTED}>
              {view.penalties.map((entry, i) => (
                <Figure key={i} label={`${monthNameAt(now, entry.month)}, ${PROGRAM_NAMES[entry.program] ?? entry.program}`} value={formatMoney(entry.amount)} />
              ))}
            </Figures>
          </div>
        ) : (
          <p className={table.muted}>None has been assessed. A penalty is not deductible for tax.</p>
        )}
      </Panel>
    </DecisionPage>
  );
}

const policies = policiesConfig.compliance;

export function ComplianceProgramsScreen() {
  const view = useView((engine) => engine.compliance(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
