import { describe, expect, it } from 'vitest';
import { COMPLIANCE_PROGRAMS, complianceConfig, examsConfig, FINDING_KINDS, opexConfig } from '../src/index';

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
