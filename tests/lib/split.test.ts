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
