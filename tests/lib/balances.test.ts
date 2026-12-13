import { describe, expect, it } from 'vitest';
import { computeBalances } from '../../src/lib/balances';
import { computeSettlements } from '../../src/lib/settlements';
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

// Acceptance criteria for #6 (specs/6-repartition-centimes.md).

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Small fixed-seed linear congruential generator (Numerical Recipes constants). */
function createLcg(seed: number): (maxExclusive: number) => number {
  let state = seed >>> 0;
  return (maxExclusive) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % maxExclusive;
  };
}

/** 200 reproducible random accounts: 1–8 participants, 1–10 expenses, 1–100000 cents. */
function randomAccounts(): { participants: Participant[]; expenses: Expense[] }[] {
  const next = createLcg(20261213);
  const accounts: { participants: Participant[]; expenses: Expense[] }[] = [];
  for (let run = 0; run < 200; run++) {
    const participantCount = 1 + next(8);
    const participants: Participant[] = Array.from({ length: participantCount }, (_, index) => ({
      id: `p${index + 1}`,
      name: `P${index + 1}`,
    }));
    const expenseCount = 1 + next(10);
    const expenses: Expense[] = [];
    for (let index = 0; index < expenseCount; index++) {
      let participantIds = participants.filter(() => next(2) === 1).map((p) => p.id);
      if (participantIds.length === 0) {
        participantIds = [participants[next(participantCount)].id];
      }
      expenses.push(
        expense({
          id: `e${index + 1}`,
          amountCents: 1 + next(100000),
          payerId: participants[next(participantCount)].id,
          participantIds,
        }),
      );
    }
    accounts.push({ participants, expenses });
  }
  return accounts;
}

describe('computeBalances / computeSettlements: leftover cents (#6)', () => {
  it('CA12 — ticket #2: 10000 cents between 3, the payer gets 6667 cents back', () => {
    const balances = computeBalances(
      [alice, bob, chloe],
      [expense({ amountCents: 10000, payerId: 'alice', participantIds: ['alice', 'bob', 'chloe'] })],
    );
    expect(balances).toEqual({ alice: 6667, bob: -3334, chloe: -3333 });

    const transfers = computeSettlements(balances);
    expect(transfers).toEqual([
      { fromId: 'bob', toId: 'alice', amountCents: 3334 },
      { fromId: 'chloe', toId: 'alice', amountCents: 3333 },
    ]);
    expect(sum(transfers.filter((t) => t.toId === 'alice').map((t) => t.amountCents))).toBe(6667);
  });

  it('CA13 — ticket #4: 1000 cents between 3, balances sum to zero', () => {
    const balances = computeBalances(
      [alice, bob, chloe],
      [expense({ amountCents: 1000, payerId: 'alice', participantIds: ['alice', 'bob', 'chloe'] })],
    );
    expect(balances).toEqual({ alice: 667, bob: -334, chloe: -333 });
    expect(sum(Object.values(balances))).toBe(0);
  });

  it('CA14 — ticket #3: three expenses between 7 people', () => {
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
    const participants: Participant[] = ids.map((id) => ({ id, name: id.toUpperCase() }));
    const balances = computeBalances(participants, [
      expense({ id: 'e1', amountCents: 10000, payerId: 'p1', participantIds: [...ids] }),
      expense({ id: 'e2', amountCents: 4550, payerId: 'p2', participantIds: [...ids] }),
      expense({ id: 'e3', amountCents: 2399, payerId: 'p3', participantIds: [...ids] }),
    ]);

    expect(balances).toEqual({
      p1: 7579,
      p2: 2128,
      p3: -22,
      p4: -2422,
      p5: -2422,
      p6: -2421,
      p7: -2420,
    });
    expect(sum(Object.values(balances))).toBe(0);

    const transfers = computeSettlements(balances);
    expect(sum(transfers.map((t) => t.amountCents))).toBe(9707);
    expect(sum(Object.values(balances).filter((value) => value > 0))).toBe(9707);
  });

  it('CA15 — balances sum to zero for any set of expenses (fixed-seed sweep)', () => {
    for (const [run, { participants, expenses }] of randomAccounts().entries()) {
      const balances = computeBalances(participants, expenses);
      expect(sum(Object.values(balances)), `run ${run}`).toBe(0);
    }
  });

  it('CA16 — settlements clear every balance with no remainder (fixed-seed sweep)', () => {
    for (const [run, { participants, expenses }] of randomAccounts().entries()) {
      const balances = computeBalances(participants, expenses);
      const transfers = computeSettlements(balances);
      const remaining: Record<string, number> = { ...balances };

      for (const { fromId, toId, amountCents } of transfers) {
        expect(Number.isInteger(amountCents), `run ${run}`).toBe(true);
        expect(amountCents, `run ${run}`).toBeGreaterThan(0);
        remaining[fromId] += amountCents;
        remaining[toId] -= amountCents;
      }

      expect(Object.values(remaining).every((value) => value === 0), `run ${run}`).toBe(true);
      expect(sum(transfers.map((t) => t.amountCents)), `run ${run}`).toBe(
        sum(Object.values(balances).filter((value) => value > 0)),
      );
    }
  });

  it("CA17 — for a single expense, the payer's balance is A − floor(A / n)", () => {
    expect(
      computeBalances(
        [alice, bob, chloe],
        [expense({ amountCents: 10000, payerId: 'alice', participantIds: ['alice', 'bob', 'chloe'] })],
      ).alice,
    ).toBe(6667);
    expect(
      computeBalances(
        [alice, bob, chloe],
        [expense({ amountCents: 1000, payerId: 'alice', participantIds: ['alice', 'bob', 'chloe'] })],
      ).alice,
    ).toBe(667);

    const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
    for (let n = 1; n <= ids.length; n++) {
      const participantIds = ids.slice(0, n);
      const participants: Participant[] = participantIds.map((id) => ({ id, name: id }));
      for (let amount = 0; amount <= 200; amount++) {
        for (const payerId of participantIds) {
          const balances = computeBalances(participants, [
            expense({ amountCents: amount, payerId, participantIds }),
          ]);
          expect(balances[payerId], `A=${amount} n=${n} payer=${payerId}`).toBe(
            amount - Math.floor(amount / n),
          );
        }
      }
    }
  });
});
