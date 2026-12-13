import { describe, expect, it } from 'vitest';
import { formatCents, parseEuros } from '../../src/lib/money';

// Intl uses narrow no-break spaces in French; normalize them to read the tests easily.
const format = (cents: number) => formatCents(cents).replace(/\s/g, ' ');

describe('formatCents', () => {
  it('formats cents as French euros', () => {
    expect(format(1250)).toBe('12,50 €');
  });

  it('always shows two decimals', () => {
    expect(format(3000)).toBe('30,00 €');
  });

  it('groups thousands', () => {
    expect(format(123456)).toBe('1 234,56 €');
  });

  it('formats negative amounts', () => {
    expect(format(-1000)).toBe('-10,00 €');
  });
});

describe('parseEuros', () => {
  it.each([
    ['30', 3000],
    ['12,5', 1250],
    ['12,50', 1250],
    ['12.50', 1250],
    ['1 234,56', 123456],
    ['10,00 €', 1000],
  ])('parses "%s" as %i cents', (input, expected) => {
    expect(parseEuros(input)).toBe(expected);
  });

  it.each(['', 'abc', '12,345', '-5', '0', '0,00'])('rejects "%s"', (input) => {
    expect(parseEuros(input)).toBeNull();
  });
});
