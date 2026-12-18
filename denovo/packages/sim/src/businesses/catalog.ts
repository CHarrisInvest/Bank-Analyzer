import { parseConfig, type AccountClass, type BankConfig } from '@denovo/config';
import { businessLineSchema, type BusinessLine, type LaunchMode } from '@denovo/config/businesses';
import type { ChartOfAccounts } from '../accounting/coa';
import { businessId } from '../core/ids';

/** The family owns the permitted combinations. A route here never implies legal clearance. */
export interface BusinessEngine {
  family: string;
  entities: readonly BusinessLine['entity'][];
  modes: readonly LaunchMode[];
  metric: BusinessLine['volumeMetric'];
  products: readonly string[];
  accounts: Readonly<Record<string, AccountClass>>;
  effects: readonly string[];
  kpis: readonly string[];
  validate(line: BusinessLine): void;
}

export interface BusinessReferences {
  engines: ReadonlyMap<string, BusinessEngine>;
  templates: ReadonlyMap<string, readonly string[]>;
  approvals: readonly string[];
  macro: readonly string[];
}

function checkAddons(line: BusinessLine, engine: BusinessEngine) {
  const nodes = new Map(line.addons.map(a => [a.id, a]));
  if (nodes.size !== line.addons.length) throw new Error(line.id + ': duplicate add-on');
  const visiting = new Set<string>();
  const complete = new Set<string>();
  function visit(id: string) {
    if (complete.has(id)) return;
    if (visiting.has(id)) throw new Error(line.id + ': add-on cycle at ' + id);
    const node = nodes.get(id);
    if (!node) throw new Error(line.id + ': unknown prerequisite ' + id);
    visiting.add(id);
    node.prereqs.forEach(visit);
    visiting.delete(id);
    for (const effect of node.effects) {
      if (!engine.effects.includes(effect.id)) throw new Error(line.id + ': unknown effect ' + effect.id);
    }
    complete.add(id);
  }
  for (const node of line.addons) visit(node.id);
}

/** Parse copies. Resolve references before any tick, retaining declared catalog order. */
export function businessCatalog(raw: readonly unknown[], bank: BankConfig, chart: ChartOfAccounts, refs: BusinessReferences) {
  const lines = raw.map((entry, index) => parseConfig('businesses[' + index + ']', businessLineSchema, entry));
  const ids = new Set(lines.map(l => l.id));
  if (ids.size !== lines.length) throw new Error('duplicate business id');
  const products = new Set([...bank.loanProducts, ...bank.depositProducts].map(p => p.id));
  return lines.map((line, index) => {
    const error = (reason: string) => new Error(line.id + ': ' + reason);
    const engine = refs.engines.get(line.revenueModel.engine);
    if (!engine || engine.family !== line.family) throw error('unknown engine or incompatible family');
    if (!engine.entities.includes(line.entity)) throw error('unsupported entity');
    if (engine.metric !== line.volumeMetric) throw error('incompatible volume unit');
    for (const mode of Object.keys(line.launchModes).sort()) {
      if (!engine.modes.some(m => m === mode)) throw error('unsupported route ' + mode);
    }
    for (const id of line.products) {
      if (!products.has(id) || !engine.products.includes(id)) throw error('unknown or incompatible product ' + id);
    }
    const fields = Object.keys(engine.accounts).sort();
    if (Object.keys(line.accounts).length !== fields.length) throw error('wrong account set');
    for (const field of fields) {
      const code = line.accounts[field];
      const at = code && chart.leafByCode.get(code);
      if (typeof at !== 'number' || chart.leaves[at]?.class !== engine.accounts[field]) throw error('invalid account ' + field);
    }
    const roles = refs.templates.get(line.staffing.templateId);
    if (!roles?.length) throw error('missing staffing template');
    for (const role of roles) if (!Object.hasOwn(bank.staffing.roles, role)) throw error('unknown role ' + role);
    for (const id of line.approvals) if (!refs.approvals.includes(id)) throw error('unknown approval ' + id);
    for (const gate of line.legalGates) {
      if (gate.kind === 'approval' && !line.approvals.some(id => id === gate.value)) throw error('unknown approval gate');
      if (gate.kind === 'license' && !line.licenses.some(l => l.name === gate.value)) throw error('unknown license gate');
    }
    for (const { variable } of line.macroFactors) if (!refs.macro.includes(variable)) throw error('unknown driver ' + variable);
    for (const link of line.synergies) {
      if (!ids.has(link.business) || link.business === line.id || !engine.effects.includes(link.effect.id)) throw error('invalid synergy');
    }
    for (const id of line.kpis) if (!engine.kpis.includes(id)) throw error('unknown KPI ' + id);
    checkAddons(line, engine);
    engine.validate(line);
    return { id: businessId(index), line };
  });
}
