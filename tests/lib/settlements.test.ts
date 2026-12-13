import { describe, expect, it } from 'vitest';
import { computeSettlements } from '../../src/lib/settlements';

describe('computeSettlements', () => {
  it('returns no transfer when everyone is even', () => {
    expect(computeSettlements({ alice: 0, bob: 0 })).toEqual([]);
  });

  it('makes the debtor pay the creditor', () => {
    expect(computeSettlements({ alice: 500, bob: -500 })).toEqual([
      { fromId: 'bob', toId: 'alice', amountCents: 500 },
    ]);
  });

  it('lets two debtors pay one creditor', () => {
    expect(computeSettlements({ alice: 2000, bob: -1000, chloe: -1000 })).toEqual([
      { fromId: 'bob', toId: 'alice', amountCents: 1000 },
      { fromId: 'chloe', toId: 'alice', amountCents: 1000 },
    ]);
  });

  it('matches the biggest debtor with the biggest creditor first', () => {
    const transfers = computeSettlements({
      alice: 3000,
      bob: 1000,
      chloe: -2500,
      david: -1500,
    });

    expect(transfers[0]).toEqual({ fromId: 'chloe', toId: 'alice', amountCents: 2500 });
    expect(transfers).toHaveLength(3);
  });

  it('settles every balance exactly', () => {
    const balances = { alice: 3000, bob: 1000, chloe: -2500, david: -1500 };
    const remaining: Record<string, number> = { ...balances };

    for (const { fromId, toId, amountCents } of computeSettlements(balances)) {
      remaining[fromId] += amountCents;
      remaining[toId] -= amountCents;
    }

    expect(Object.values(remaining).every((value) => value === 0)).toBe(true);
  });
});
