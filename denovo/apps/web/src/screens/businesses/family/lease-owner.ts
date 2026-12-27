/** The words of leasing where a company of the holding company leases, outside the bank: the money, the people and the leases are its own (Stage 35, E6). */
import type { FamilyTopic } from '@denovo/config';

export const forOwner = (line: string, text: string): string =>
  line === 'leasingCompany' ? text.replaceAll('the bank’s common costs', 'the group’s common costs').replaceAll('the bank', 'this company').replaceAll('The bank', 'This company').replace('and the company is paid', 'and the servicer is paid') : text;
export const ownTopic = (line: string, topic: FamilyTopic): FamilyTopic => ({ ...topic, what: forOwner(line, topic.what), risks: forOwner(line, topic.risks), affects: topic.affects.map((one) => forOwner(line, one)) });
