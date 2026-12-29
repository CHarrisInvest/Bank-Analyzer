import { describe, expect, it } from 'vitest';
import { bankConfig, ConfigError, fillText, guidanceConfig, guidanceFrom } from '../src/index';

/** What every business shares (19 §6): each control explained, its risks and lags told, and other banks’ figures shown or their absence explained. */
const SHARED = ['Launch', 'Route', 'Price', 'Growth', 'Posture', 'Renew', 'Restart', 'Cancel', 'Close', 'Convert', 'Offer', 'Capital', 'Commit', 'Advance', 'Distribute', 'Allocation', 'Mode', 'People', 'Most', 'Utilization'].map((name) => `business${name}`)
  .concat('partnerRenew', 'programBid', 'programDecline', 'programRenew');

describe('guidance filled from config', () => {
  it('writes a figure in the way its place asks', () => {
    const config = { ...bankConfig, probe: { share: 0.125, cents: 12_345_600_000, dollars: 1_500, odd: 12.5, one: 1, six: 6, eighteen: 18, many: 25_000, times: 2.5, list: [0, 7] } };
    const show = (text: string) => fillText(text, config);
    expect(show('{percent:probe.share}, {percent:probe.one}')).toBe('12.5%, 100%');
    expect(show('{cents:probe.cents}, {dollars:probe.dollars}, {dollars:probe.odd}')).toBe('$123.46 million, $1,500, $12.50');
    expect(show('{months:probe.one}, {months:probe.six}, {months:probe.eighteen}')).toBe('one month, six months, 18 months');
    expect(show('{count:probe.six}, {count:probe.many}, {multiple:probe.times}, {count:probe.list.1}')).toBe('six, 25,000, 2.5 times, seven');
    expect(show('No figure at all.')).toBe('No figure at all.');
  });

  it('refuses a placeholder that names no figure, no way of writing one, or is not closed', () => {
    for (const text of ['{months:authority.oldMonths}', '{weeks:authority.newMonths}', '{authority.newMonths}', '{percent:authority}', '{percent:authority.source}', '{}', '{months:authority.newMonths', '{months:toString.length}']) expect(() => fillText(text, bankConfig), text).toThrow(RangeError);
    const source = { schemaVersion: 1, controls: { one: { what: 'Takes {months:nowhere.at.all}.', affects: ['Cash'] } } };
    expect(() => guidanceFrom(bankConfig, source)).toThrow(ConfigError);
    expect(() => guidanceFrom(bankConfig, source)).toThrow(/controls\.one: \{months:nowhere\.at\.all\}/);
  });

  it('leaves no placeholder in what the player reads', () => {
    expect(JSON.stringify(guidanceConfig.controls)).not.toMatch(/\{(percent|dollars|cents|months|count|multiple):/);
  });

  it('changes the text when the figure changes, and only there', () => {
    const { authority, service } = bankConfig;
    expect(guidanceConfig.controls['businessLaunch']?.risks).toContain('Setting up then takes six months, or three months for a partner’s service');
    const slower = guidanceFrom({ ...bankConfig, authority: { ...authority, newMonths: 9 as unknown as typeof authority.newMonths }, service: { ...service, pricing: { ...service.pricing, discount: 0.85 } } }).controls;
    expect(slower['businessLaunch']?.risks).toContain('Setting up then takes nine months, or three months for a partner’s service');
    expect(slower['businessPrice']?.risks).toContain('The discount charges 85% of the usual price');
    const changed = Object.keys(slower).filter((id) => JSON.stringify(slower[id]) !== JSON.stringify(guidanceConfig.controls[id]));
    expect(changed.sort()).toEqual(['businessLaunch', 'businessPrice', 'businessRoute']);
  });

  it('explains what every business shares', () => {
    for (const id of SHARED) {
      const topic = guidanceConfig.controls[id];
      expect(topic, id).toBeDefined();
      for (const text of [topic?.what, topic?.risks, topic?.peers, ...(topic?.affects ?? [])]) {
        expect(text, id).toBeTruthy();
        // Nothing of the engine's, and none of the marks 19 §10 bans.
        expect(text, id).not.toMatch(/[·→_#]|\bcents\b|\b[a-z]+[A-Z]\w*/);
      }
      expect(topic?.what.endsWith('.'), id).toBe(true);
    }
  });
});
