import raw from '../data/businesses/examples/mortgage.json' with { type: 'json' };
import { businessLineSchema } from './businesses';
import { parseConfig } from './parse';

export const exampleMortgage = parseConfig('businesses/examples/mortgage.json', businessLineSchema, raw);
