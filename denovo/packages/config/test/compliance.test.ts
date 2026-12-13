import { describe, expect, it } from 'vitest';
import { capitalConfig, COMPLIANCE_PROGRAMS, complianceConfig, ENFORCEMENT_ACTIONS, enforcementConfig, examsConfig, FINDING_KINDS, opexConfig } from '../src/index';

describe('compliance', () => {
  it('books every program, remediation and the step-up to an operating cost line that exists', () => {
    const lines = opexConfig.lines.map((line) => line.id);
    for (const id of COMPLIANCE_PROGRAMS) expect(lines, id).toContain(complianceConfig.programs[id].line);
    expect(lines).toContain(complianceConfig.remediation.line);
    expect(lines).toContain(complianceConfig.concentration.stepUp.line);
  });

  it('gives every kind of finding a deadline, and a program finding its kind', () => {
    for (const kind of FINDING_KINDS) expect(complianceConfig.findings[kind].deadlineMonths, kind).toBeGreaterThan(0);
    for (const id of COMPLIANCE_PROGRAMS) expect(FINDING_KINDS).toContain(id);
    // A finding on a program can be met before its deadline.
    for (const id of COMPLIANCE_PROGRAMS) expect(complianceConfig.findings[id].deadlineMonths).toBeGreaterThanOrEqual(complianceConfig.remediation.months);
  });

  it('judges the findings and the programs in management', () => {
    expect(examsConfig.metrics.findings.component).toBe('management');
    expect(examsConfig.metrics.compliance.component).toBe('management');
    // A program run at the standard is satisfactory, no better.
    const [strong, satisfactory] = examsConfig.metrics.compliance.bands;
    expect(complianceConfig.level.standard).toBeLessThan(strong);
    expect(complianceConfig.level.standard).toBeGreaterThan(satisfactory);
  });
});

describe('enforcement', () => {
  it('lifts no action a report calls for less than, faster than one step at a time, and turns the other banks around only under an action', () => {
    expect(enforcementConfig.ladder.byComposite[0]).toBe('none');
    expect(enforcementConfig.ladder.byComposite[4]).toBe('consent');
    expect(ENFORCEMENT_ACTIONS.indexOf(enforcementConfig.otherBanks.turnaroundFrom)).toBeGreaterThan(0);
  });

  it('holds a consent order to a capital directive, and its capital levels above well capitalized', () => {
    expect(enforcementConfig.actions.consent.capitalDirective).toBe(true);
    expect(enforcementConfig.consentOrder.capital.leverage).toBeGreaterThan(capitalConfig.pca[0]?.leverage ?? 1);
    expect(enforcementConfig.consentOrder.capital.total).toBeGreaterThan(capitalConfig.pca[0]?.total ?? 1);
  });

  it('judges a de novo bank against its plan in management', () => {
    expect(examsConfig.metrics.planDeviation.component).toBe('management');
    // A bank at the edge of its plan's band is rated no better than satisfactory on it.
    expect(enforcementConfig.deNovoPlan.assetBand).toBeGreaterThanOrEqual(examsConfig.metrics.planDeviation.bands[1]);
  });
});
