import { describe, expect, it } from 'vitest';
import { assessmentsConfig, craConfig, opexConfig, thresholdsConfig } from '../src/index';

describe('deposit insurance and the size thresholds', () => {
  it('prices from the least risk up: a worse composite is never bounded lower, and the lower schedules are lower', () => {
    for (const schedule of assessmentsConfig.schedules) {
      schedule.established.forEach(([least, most], i) => {
        const before = schedule.established[i - 1];
        if (before) {
          expect(least).toBeGreaterThanOrEqual(before[0]);
          expect(most).toBeGreaterThanOrEqual(before[1]);
        }
      });
    }
    assessmentsConfig.schedules.forEach((schedule, i) => {
      const before = assessmentsConfig.schedules[i - 1];
      if (!before) return;
      expect(schedule.large[0]).toBeLessThanOrEqual(before.large[0]);
      expect(schedule.uniformShift).toBeLessThanOrEqual(before.uniformShift);
      schedule.established.forEach(([least], c) => expect(least).toBeLessThanOrEqual(before.established[c]?.[0] ?? least));
    });
  });

  it('puts the costs of every threshold on an operating cost line, above the act’s size lines where they are the act’s', () => {
    const lines = opexConfig.lines.map((line) => line.id);
    for (const threshold of thresholdsConfig.thresholds) expect(lines, threshold.id).toContain(threshold.line);
    expect(lines).toContain(thresholdsConfig.cra.intermediate.line);
    expect(lines).toContain(thresholdsConfig.cra.large.line);
    expect(thresholdsConfig.cra.intermediate.scaleTo).toBeGreaterThan(craConfig.sizes.intermediateFrom);
    expect(thresholdsConfig.cra.large.scaleTo).toBeGreaterThan(craConfig.sizes.largeFrom);
    // The large bank's pricing starts at the threshold the CFPB's supervision does.
    expect(thresholdsConfig.thresholds.find((threshold) => threshold.id === 'large')?.assets).toBe(assessmentsConfig.large.fromAssets);
  });
});
