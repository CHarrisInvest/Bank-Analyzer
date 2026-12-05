/** Names of products, securities and levels, straight from config. */
import { depositProducts, loanProducts, securitiesConfig, tiersConfig } from '@denovo/config';

const NAMES = new Map<string, string>([...depositProducts, ...loanProducts, ...securitiesConfig.classes].map((p) => [p.id, p.name]));

export const nameOf = (id: string): string => NAMES.get(id) ?? id;

export function levelName(control: string, level: number): string {
  const list = control === 'loanStandardsLevel' ? tiersConfig.standards : tiersConfig.pricingLevels;
  return list.find((l) => l.level === level)?.name ?? String(level);
}
