import { describe, expect, expectTypeOf, it } from 'vitest';
import { signedIn, type UndatedOrders } from '../src/state/signed';

describe('an order signed for the month to be played', () => {
  it('is stamped with it, alone or in a batch', () => {
    expect(signedIn(7, { business: { id: 3, action: 'runoff' }, entityOrders: [{ id: 3, action: 'capitalize', amount: 100 }, { id: 4, action: 'commit', amount: 0 }] })).toEqual({
      business: { id: 3, action: 'runoff', month: 7 },
      entityOrders: [{ id: 3, action: 'capitalize', amount: 100, month: 7 }, { id: 4, action: 'commit', amount: 0, month: 7 }],
    });
    expect(signedIn(7, {})).toEqual({});
  });
  it('covers every order of a business that carries a date, and nothing that does not', () => {
    expectTypeOf<keyof UndatedOrders>().toEqualTypeOf<'allocation' | 'agencyTransfer' | 'business' | 'cardTransfer' | 'community' | 'dataServices' | 'entityOrders' | 'insurer' | 'lease' | 'mortgage' | 'sba' | 'securitization' | 'service' | 'servicing' | 'swaps' | 'syndications' | 'titleCompany' | 'treasury' | 'trustTransfer' | 'underwriting' | 'wealthTransfer'>();
  });
});
