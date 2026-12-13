import { describe, expect, it } from 'vitest';
import { splitEqually } from '../../src/lib/split';

describe('splitEqually', () => {
  it('splits 30,00 € equally between 3 people', () => {
    expect(splitEqually(3000, ['alice', 'bob', 'chloe'])).toEqual({
      alice: 1000,
      bob: 1000,
      chloe: 1000,
    });
  });

  it('splits 10,00 € equally between 2 people', () => {
    expect(splitEqually(1000, ['alice', 'bob'])).toEqual({
      alice: 500,
      bob: 500,
    });
  });

  it('gives the whole amount to a single participant', () => {
    expect(splitEqually(4200, ['alice'])).toEqual({ alice: 4200 });
  });

  it('returns no shares when nobody takes part', () => {
    expect(splitEqually(1000, [])).toEqual({});
  });
});

// Acceptance criteria for #6 (specs/6-repartition-centimes.md).
// Typed with the expected interface: the third argument `payerId` is optional.
type SplitWithPayer = (
  amountCents: number,
  participantIds: string[],
  payerId?: string,
) => Record<string, number>;
const split: SplitWithPayer = splitEqually;

const ID_POOL = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];

/** Every (n, A, payer position) case of the spec's deterministic sweep. */
function* sweepCases(): Generator<{ amount: number; ids: string[]; payerId?: string }> {
  for (let n = 1; n <= 8; n++) {
    const ids = ID_POOL.slice(0, n);
    for (let amount = 0; amount <= 500; amount++) {
      yield { amount, ids };
      for (let payerIndex = 0; payerIndex < n; payerIndex++) {
        yield { amount, ids, payerId: ids[payerIndex] };
      }
    }
  }
}

describe('splitEqually: leftover cents (#6)', () => {
  it('CA1 — shares are one non-negative integer per id and sum to the amount', () => {
    for (const { amount, ids, payerId } of sweepCases()) {
      const shares = split(amount, ids, payerId);
      const context = `A=${amount} ids=${ids.join(',')} payer=${payerId ?? 'none'}`;

      expect(Object.keys(shares).sort(), context).toEqual([...ids].sort());
      for (const id of ids) {
        expect(Number.isInteger(shares[id]), context).toBe(true);
        expect(shares[id], context).toBeGreaterThanOrEqual(0);
      }
      const total = Object.values(shares).reduce((sum, value) => sum + value, 0);
      expect(total, context).toBe(amount);
    }
  });

  it('CA2 — shares differ by at most 1 cent and exactly A % n get the extra cent', () => {
    for (const { amount, ids, payerId } of sweepCases()) {
      const shares = split(amount, ids, payerId);
      const context = `A=${amount} ids=${ids.join(',')} payer=${payerId ?? 'none'}`;
      const n = ids.length;
      const q = Math.floor(amount / n);
      const values = ids.map((id) => shares[id]);

      expect(Math.max(...values) - Math.min(...values), context).toBe(amount % n === 0 ? 0 : 1);
      for (const value of values) {
        expect([q, q + 1], context).toContain(value);
      }
      expect(values.filter((value) => value === q + 1).length, context).toBe(amount % n);
    }
  });

  it('CA3 — leftover cents go to the first non-payer participants, in list order', () => {
    expect(split(10000, ['alice', 'bob', 'chloe'], 'alice')).toEqual({
      alice: 3333,
      bob: 3334,
      chloe: 3333,
    });
    expect(split(10000, ['chloe', 'bob', 'alice'], 'alice')).toEqual({
      chloe: 3334,
      bob: 3333,
      alice: 3333,
    });
    expect(split(10001, ['alice', 'bob', 'chloe'], 'alice')).toEqual({
      alice: 3333,
      bob: 3334,
      chloe: 3334,
    });
  });

  it('CA4 — without a payer in the list, leftover cents go to the first participants', () => {
    expect(split(10000, ['alice', 'bob', 'chloe'])).toEqual({
      alice: 3334,
      bob: 3333,
      chloe: 3333,
    });
    expect(split(1001, ['bob', 'chloe'], 'alice')).toEqual({ bob: 501, chloe: 500 });
  });

  it('CA5 — the payer never gets an extra cent, whatever their position', () => {
    for (const { amount, ids, payerId } of sweepCases()) {
      if (payerId === undefined) continue;
      const shares = split(amount, ids, payerId);
      expect(shares[payerId], `A=${amount} ids=${ids.join(',')} payer=${payerId}`).toBe(
        Math.floor(amount / ids.length),
      );
    }
  });

  it('CA6 — the split is deterministic and does not mutate its input', () => {
    const ids = ['alice', 'bob', 'chloe'];
    const first = split(10000, ids, 'alice');
    expect(split(10000, ids, 'alice')).toEqual(first);
    expect(split(10000, ids, 'alice')).toEqual(first);
    expect(ids).toEqual(['alice', 'bob', 'chloe']);

    for (const { amount, ids: sweepIds, payerId } of sweepCases()) {
      const before = [...sweepIds];
      expect(split(amount, sweepIds, payerId)).toEqual(split(amount, sweepIds, payerId));
      expect(sweepIds).toEqual(before);
    }
  });

  it('CA7 — evenly divisible amounts are unchanged', () => {
    expect(split(3000, ['alice', 'bob', 'chloe'], 'alice')).toEqual({
      alice: 1000,
      bob: 1000,
      chloe: 1000,
    });
    expect(split(1000, ['alice', 'bob'], 'alice')).toEqual({ alice: 500, bob: 500 });
    expect(split(3000, ['alice', 'bob', 'chloe'])).toEqual({
      alice: 1000,
      bob: 1000,
      chloe: 1000,
    });
    expect(split(1000, ['alice', 'bob'])).toEqual({ alice: 500, bob: 500 });
  });

  it('CA8 — ticket #4: 1000 cents between 3', () => {
    const shares = split(1000, ['alice', 'bob', 'chloe'], 'alice');
    expect(shares).toEqual({ alice: 333, bob: 334, chloe: 333 });
    expect(Object.values(shares).reduce((sum, value) => sum + value, 0)).toBe(1000);
  });

  it('CA9 — a single participant gets the whole amount', () => {
    expect(split(4200, ['alice'])).toEqual({ alice: 4200 });
    expect(split(4201, ['alice'], 'alice')).toEqual({ alice: 4201 });
  });

  it('CA10 — amount smaller than the number of participants', () => {
    expect(split(2, ['alice', 'bob', 'chloe'], 'alice')).toEqual({ alice: 0, bob: 1, chloe: 1 });
    expect(split(2, ['alice', 'bob', 'chloe'])).toEqual({ alice: 1, bob: 1, chloe: 0 });
  });

  it('CA11 — zero amount and empty participant list', () => {
    expect(split(0, ['alice', 'bob', 'chloe'], 'alice')).toEqual({ alice: 0, bob: 0, chloe: 0 });
    expect(split(1000, [])).toEqual({});
  });
});
