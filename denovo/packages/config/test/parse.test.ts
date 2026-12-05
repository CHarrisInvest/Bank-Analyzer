import { describe, expect, it } from 'vitest';
import { ConfigError, gameConfig, gameConfigSchema, parseConfig } from '../src/index';

describe('config parsing', () => {
  it('loads the shipped game config', () => {
    expect(gameConfig.startDate).toBe('2026-07-01');
    expect(gameConfig.dataAsOf).toBe('2026-06-30');
  });

  it('rejects a wrong schemaVersion, bad values and unknown keys, naming each field', () => {
    const bad = { schemaVersion: 2, startDate: 'July 2026', dataAsOf: '2026-06-30', extra: 1 };
    let error: unknown;
    try {
      parseConfig('game.json', gameConfigSchema, bad);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as ConfigError).message;
    expect(message).toContain('game.json');
    expect(message).toContain('schemaVersion');
    expect(message).toContain('startDate');
    expect(message).toContain('extra');
  });
});
