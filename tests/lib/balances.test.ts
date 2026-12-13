import { describe, expect, it } from 'vitest';
import { computeBalances } from '../../src/lib/balances';
import type { Expense, Participant } from '../../src/lib/types';

const alice: Participant = { id: 'alice', name: 'Alice' };
const bob: Participant = { id: 'bob', name: 'Bob' };
const chloe: Participant = { id: 'chloe', name: 'Chloé' };

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'e1',
    label: 'Resto',
    amountCents: 0,
    payerId: 'alice',
    participantIds: [],
    ...overrides,
  };
}

describe('computeBalances', () => {
  it('starts everyone at zero when there are no expenses', () => {
    expect(computeBalances([alice, bob], [])).toEqual({ alice: 0, bob: 0 });
  });

  it('credits the payer and debits everyone who shares the expense', () => {
    const resto = expense({
      amountCents: 3000,
      payerId: 'alice',
      participantIds: ['alice', 'bob', 'chloe'],
    });

    expect(computeBalances([alice, bob, chloe], [resto])).toEqual({
      alice: 2000,
      bob: -1000,
      chloe: -1000,
    });
  });

  it('adds up several expenses', () => {
    const resto = expense({
      id: 'e1',
      amountCents: 3000,
      payerId: 'alice',
      participantIds: ['alice', 'bob', 'chloe'],
    });
    const taxi = expense({
      id: 'e2',
      label: 'Taxi',
      amountCents: 2000,
      payerId: 'bob',
      participantIds: ['bob', 'chloe'],
    });

    expect(computeBalances([alice, bob, chloe], [resto, taxi])).toEqual({
      alice: 2000,
      bob: 0,
      chloe: -2000,
    });
  });

  it('balances always sum to zero when amounts split evenly', () => {
    const balances = computeBalances(
      [alice, bob, chloe],
      [
        expense({ amountCents: 6000, payerId: 'chloe', participantIds: ['alice', 'bob', 'chloe'] }),
        expense({ amountCents: 1000, payerId: 'alice', participantIds: ['alice', 'bob'] }),
      ],
    );

    const total = Object.values(balances).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(0);
  });
});
