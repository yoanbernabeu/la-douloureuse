import { describe, expect, it } from 'vitest';

// Acceptance criterion CA18 for #6 (specs/6-repartition-centimes.md):
// the tests that existed before #6 must still be there, unchanged. They are run
// by `pnpm test` together with this file; this test only checks they are present.
const EXISTING_TESTS: Record<string, string[]> = {
  'split.test.ts': [
    "it('splits 30,00 € equally between 3 people'",
    "it('splits 10,00 € equally between 2 people'",
    "it('gives the whole amount to a single participant'",
    "it('returns no shares when nobody takes part'",
  ],
  'balances.test.ts': [
    "it('starts everyone at zero when there are no expenses'",
    "it('credits the payer and debits everyone who shares the expense'",
    "it('adds up several expenses'",
    "it('balances always sum to zero when amounts split evenly'",
  ],
  'settlements.test.ts': [
    "it('returns no transfer when everyone is even'",
    "it('makes the debtor pay the creditor'",
    "it('lets two debtors pay one creditor'",
    "it('matches the biggest debtor with the biggest creditor first'",
    "it('settles every balance exactly'",
  ],
  'state.test.ts': [
    "it('round-trips through serialization'",
    "it('falls back to an empty state for missing or broken data'",
    "it('removes the participant, the expenses they paid and their shares'",
  ],
  'money.test.ts': [
    "it('formats cents as French euros'",
    "it('always shows two decimals'",
    "it('groups thousands'",
    "it('formats negative amounts'",
  ],
};

const SOURCES = import.meta.glob<string>('./*.test.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('existing tests (#6)', () => {
  it('CA18 — the pre-existing tests of tests/lib/ are still present', () => {
    for (const [file, titles] of Object.entries(EXISTING_TESTS)) {
      const source = SOURCES[`./${file}`];
      expect(source, file).toBeTypeOf('string');
      for (const title of titles) {
        expect(source, `${file}: ${title}`).toContain(title);
      }
    }
  });
});
