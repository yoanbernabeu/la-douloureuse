import { describe, expect, it } from 'vitest';
import { computeBalances } from '../../src/lib/balances';
import { computeSettlements } from '../../src/lib/settlements';
import { emptyState, removeParticipant, serializeState, type AppState } from '../../src/lib/state';
import type { Expense, Participant } from '../../src/lib/types';

// Acceptance tests for #9 (specs/9-undo-remove-participant.md).
// The module is imported inside each test so that, while it does not exist yet,
// every criterion fails on its own instead of the whole file failing at import.
type RemovalModule = typeof import('../../src/lib/removal');
const load = (): Promise<RemovalModule> => import('../../src/lib/removal');

const ALICE = { id: 'alice', name: 'Alice' };
const BOB = { id: 'bob', name: 'Bob' };
const CHLOE = { id: 'chloe', name: 'Chloé' };
const DAVID = { id: 'david', name: 'David' };

/** Reference state `S` of the spec, built fresh for every use. */
function makeS(): AppState {
  return {
    participants: [{ ...ALICE }, { ...BOB }, { ...CHLOE }, { ...DAVID }],
    expenses: [
      { id: 'e1', label: 'Courses', amountCents: 3000, payerId: 'alice', participantIds: ['alice', 'bob', 'chloe'] },
      { id: 'e2', label: 'Essence', amountCents: 4500, payerId: 'bob', participantIds: ['alice', 'bob', 'chloe'] },
      { id: 'e3', label: 'Cadeau', amountCents: 1000, payerId: 'bob', participantIds: ['alice'] },
      { id: 'e4', label: 'Taxi', amountCents: 1200, payerId: 'chloe', participantIds: ['bob', 'chloe'] },
      { id: 'e5', label: 'Café', amountCents: 500, payerId: 'alice', participantIds: ['alice'] },
    ],
  };
}

const S_BALANCES = { alice: -500, bob: 2400, chloe: -1900, david: 0 };
const S_SETTLEMENTS = [
  { fromId: 'chloe', toId: 'bob', amountCents: 1900 },
  { fromId: 'alice', toId: 'bob', amountCents: 500 },
];

const deepCopy = (state: AppState): AppState => JSON.parse(JSON.stringify(state)) as AppState;

describe('getRemovalImpact (#9)', () => {
  it('CA1 — payer and only beneficiary, each expense counted once', async () => {
    const { getRemovalImpact } = await load();
    expect(getRemovalImpact(makeS(), 'alice')).toEqual({ deletedExpenses: 3, resplitExpenses: 1 });
  });

  it('CA2 — removing a payer who is also a beneficiary elsewhere', async () => {
    const { getRemovalImpact } = await load();
    expect(getRemovalImpact(makeS(), 'bob')).toEqual({ deletedExpenses: 2, resplitExpenses: 2 });
    expect(getRemovalImpact(makeS(), 'chloe')).toEqual({ deletedExpenses: 1, resplitExpenses: 2 });
  });

  it('CA3 — participant without any expense', async () => {
    const { getRemovalImpact } = await load();
    expect(getRemovalImpact(makeS(), 'david')).toEqual({ deletedExpenses: 0, resplitExpenses: 0 });
  });

  it('CA4 — only re-split expenses', async () => {
    const { getRemovalImpact } = await load();
    const state: AppState = {
      participants: [{ ...ALICE }, { ...BOB }],
      expenses: [
        { id: 'e1', label: 'Resto', amountCents: 3000, payerId: 'alice', participantIds: ['alice', 'bob'] },
      ],
    };
    expect(getRemovalImpact(state, 'bob')).toEqual({ deletedExpenses: 0, resplitExpenses: 1 });
  });

  it('CA5 — unknown id and empty state', async () => {
    const { getRemovalImpact } = await load();
    expect(getRemovalImpact(makeS(), 'inconnu')).toEqual({ deletedExpenses: 0, resplitExpenses: 0 });
    expect(getRemovalImpact(emptyState(), 'alice')).toEqual({ deletedExpenses: 0, resplitExpenses: 0 });
  });

  it('CA6 — consistent with removeParticipant', async () => {
    const { getRemovalImpact } = await load();
    const S = makeS();
    for (const id of ['alice', 'bob', 'chloe', 'david', 'inconnu']) {
      const impact = getRemovalImpact(S, id);
      const after = removeParticipant(S, id);
      expect(impact.deletedExpenses, id).toBe(S.expenses.length - after.expenses.length);
      const resplit = after.expenses.filter((e) => {
        const original = S.expenses.find((o) => o.id === e.id);
        return original !== undefined && original.participantIds.length !== e.participantIds.length;
      }).length;
      expect(impact.resplitExpenses, id).toBe(resplit);
    }
  });

  it('CA7 — does not modify its input', async () => {
    const { getRemovalImpact } = await load();
    const S = makeS();
    const copy = deepCopy(S);
    getRemovalImpact(S, 'alice');
    expect(S).toEqual(copy);
  });
});

describe('formatRemovalMessage (#9)', () => {
  it('CA8 — exact texts, singular, plural and zero', async () => {
    const { formatRemovalMessage } = await load();
    expect(formatRemovalMessage('Alice', { deletedExpenses: 3, resplitExpenses: 1 })).toBe(
      'Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement.',
    );
    expect(formatRemovalMessage('Bob', { deletedExpenses: 2, resplitExpenses: 2 })).toBe(
      'Participant retiré : Bob. 2 dépenses supprimées, 2 dépenses réparties autrement.',
    );
    expect(formatRemovalMessage('Chloé', { deletedExpenses: 1, resplitExpenses: 2 })).toBe(
      'Participant retiré : Chloé. 1 dépense supprimée, 2 dépenses réparties autrement.',
    );
    expect(formatRemovalMessage('Bob', { deletedExpenses: 0, resplitExpenses: 1 })).toBe(
      'Participant retiré : Bob. 1 dépense répartie autrement.',
    );
    expect(formatRemovalMessage('Alice', { deletedExpenses: 1, resplitExpenses: 0 })).toBe(
      'Participant retiré : Alice. 1 dépense supprimée.',
    );
    expect(formatRemovalMessage('David', { deletedExpenses: 0, resplitExpenses: 0 })).toBe(
      'Participant retiré : David.',
    );
  });

  it('CA9 — the name is used as is, not escaped nor transformed', async () => {
    const { formatRemovalMessage } = await load();
    const name = '<img src=x onerror=alert(1)>';
    expect(formatRemovalMessage(name, { deletedExpenses: 0, resplitExpenses: 0 })).toBe(
      'Participant retiré : <img src=x onerror=alert(1)>.',
    );
  });
});

describe('removeParticipantWithUndo (#9)', () => {
  it('CA10 — the removal is applied immediately, behaviour unchanged', async () => {
    const { removeParticipantWithUndo } = await load();
    const S = makeS();
    const result = removeParticipantWithUndo(S, 'alice', 1_000_000);
    expect(result.state).toEqual(removeParticipant(makeS(), 'alice'));
    expect(result.state).toEqual({
      participants: [BOB, CHLOE, DAVID],
      expenses: [
        { id: 'e2', label: 'Essence', amountCents: 4500, payerId: 'bob', participantIds: ['bob', 'chloe'] },
        { id: 'e4', label: 'Taxi', amountCents: 1200, payerId: 'chloe', participantIds: ['bob', 'chloe'] },
      ],
    });
    const balances = computeBalances(result.state.participants, result.state.expenses);
    expect(balances).toEqual({ bob: 1650, chloe: -1650, david: 0 });
    expect(computeSettlements(balances)).toEqual([{ fromId: 'chloe', toId: 'bob', amountCents: 1650 }]);
  });

  it('CA11 — content of the undo offer', async () => {
    const { removeParticipantWithUndo, UNDO_DELAY_MS } = await load();
    const result = removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    expect(result.pending).not.toBeNull();
    const pending = result.pending!;
    expect(pending.before).toEqual(makeS());
    expect(pending.after).toEqual(result.state);
    expect(pending.message).toBe(
      'Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement.',
    );
    expect(pending.expiresAt).toBe(1_010_000);
    expect(UNDO_DELAY_MS).toBe(10000);
  });

  it('CA12 — participant without expense, undo is still offered', async () => {
    const { removeParticipantWithUndo } = await load();
    const S = makeS();
    const result = removeParticipantWithUndo(S, 'david', 0);
    expect(result.state.participants).toEqual([ALICE, BOB, CHLOE]);
    expect(result.state.expenses).toEqual(S.expenses);
    expect(result.pending).not.toBeNull();
    expect(result.pending!.message).toBe('Participant retiré : David.');
  });

  it('CA13 — unknown id, nothing changes and nothing to undo', async () => {
    const { removeParticipantWithUndo } = await load();
    const S = makeS();
    const result = removeParticipantWithUndo(S, 'inconnu', 0);
    expect(result.state).toEqual(makeS());
    expect(result.pending).toBeNull();
  });

  it('CA14 — the snapshot is independent from the state', async () => {
    const { removeParticipantWithUndo } = await load();
    const S = makeS();
    const copy = deepCopy(S);
    const result = removeParticipantWithUndo(S, 'alice', 0);
    expect(S).toEqual(copy);
    S.participants[0].name = 'Modifié';
    S.expenses[0].amountCents = 1;
    expect(result.pending).not.toBeNull();
    expect(result.pending!.before).toEqual(makeS());
    expect(result.pending!.before.participants[0].name).toBe('Alice');
    expect(result.pending!.before.expenses[0].amountCents).toBe(3000);
  });
});

describe('canUndo / undoRemoval (#9)', () => {
  const setup = async () => {
    const mod = await load();
    const r = mod.removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    return { ...mod, r, p: r.pending };
  };

  it('CA15 — undo restores exactly the previous state, to the cent', async () => {
    const { undoRemoval, r, p } = await setup();
    const S = makeS();
    const restored = undoRemoval(p, r.state, 1_005_000);
    expect(restored).not.toBeNull();
    const result = restored!;
    expect(result).toEqual(S);
    expect(result.participants.map((x: Participant) => x.id)).toEqual(['alice', 'bob', 'chloe', 'david']);
    expect(result.expenses.map((e: Expense) => e.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
    expect(serializeState(result)).toBe(serializeState(S));
    const balances = computeBalances(result.participants, result.expenses);
    expect(balances).toEqual(S_BALANCES);
    expect(computeSettlements(balances)).toEqual(S_SETTLEMENTS);
    expect(result).not.toBe(p!.before);
    result.participants[0].name = 'Modifié';
    result.expenses[0].participantIds.push('david');
    expect(p!.before).toEqual(S);
  });

  it('CA16 — 10-second window, bounds included', async () => {
    const { canUndo, undoRemoval, r, p } = await setup();
    expect(canUndo(p, r.state, 1_000_000)).toBe(true);
    expect(canUndo(p, r.state, 1_009_999)).toBe(true);
    expect(canUndo(p, r.state, 1_010_000)).toBe(false);
    expect(undoRemoval(p, r.state, 1_010_000)).toBeNull();
    expect(canUndo(p, r.state, 1_020_000)).toBe(false);
    expect(canUndo(null, r.state, 1_000_000)).toBe(false);
    expect(undoRemoval(null, r.state, 1_000_000)).toBeNull();
  });

  it('CA17 — any change after the removal cancels the offer', async () => {
    const { canUndo, undoRemoval, r, p } = await setup();
    const now = 1_005_000;
    const changed: Record<string, AppState> = {
      'participant added': {
        ...r.state,
        participants: [...r.state.participants, { id: 'emma', name: 'Emma' }],
      },
      'expense added': {
        ...r.state,
        expenses: [
          ...r.state.expenses,
          { id: 'e6', label: 'Pain', amountCents: 300, payerId: 'bob', participantIds: ['bob'] },
        ],
      },
      'expense deleted': { ...r.state, expenses: r.state.expenses.filter((e: Expense) => e.id !== 'e4') },
      'clear all': emptyState(),
    };
    for (const [label, current] of Object.entries(changed)) {
      expect(canUndo(p, current, now), label).toBe(false);
      expect(undoRemoval(p, current, now), label).toBeNull();
    }
    expect(canUndo(p, deepCopy(r.state), now)).toBe(true);
  });

  it('CA18 — only the last removal can be undone', async () => {
    const { removeParticipantWithUndo, canUndo, undoRemoval } = await load();
    const r1 = removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    const r2 = removeParticipantWithUndo(r1.state, 'bob', 1_003_000);
    expect(canUndo(r1.pending, r2.state, 1_004_000)).toBe(false);
    expect(undoRemoval(r2.pending, r2.state, 1_004_000)).toEqual(r1.state);
    expect(r2.pending).not.toBeNull();
    expect(r2.pending!.expiresAt).toBe(1_013_000);
  });
});

// CA19 to CA25 are UI criteria checked by hand and in code review (no DOM test
// environment in this repo). Only their pure-logic parts are covered here.
describe('UI criteria, pure-logic parts (#9)', () => {
  it('CA21 — (logic part) undoing restores what was stored before the removal', async () => {
    const { removeParticipantWithUndo, undoRemoval } = await load();
    const storedBefore = serializeState(makeS());
    const r = removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    const restored = undoRemoval(r.pending, r.state, 1_001_000);
    expect(restored).not.toBeNull();
    expect(serializeState(restored!)).toBe(storedBefore);
  });

  it('CA23 — (logic part) the state to store right after the removal is the removed one', async () => {
    const { removeParticipantWithUndo } = await load();
    const r = removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    expect(serializeState(r.state)).toBe(serializeState(removeParticipant(makeS(), 'alice')));
  });

  it('CA24 — (logic part) undoing the second removal brings Bob back but not Alice', async () => {
    const { removeParticipantWithUndo, undoRemoval, formatRemovalMessage, getRemovalImpact } = await load();
    const r1 = removeParticipantWithUndo(makeS(), 'alice', 1_000_000);
    const r2 = removeParticipantWithUndo(r1.state, 'bob', 1_003_000);
    expect(r2.pending).not.toBeNull();
    expect(r2.pending!.message).toBe(formatRemovalMessage('Bob', getRemovalImpact(r1.state, 'bob')));
    const restored = undoRemoval(r2.pending, r2.state, 1_004_000);
    expect(restored!.participants.map((x: Participant) => x.id)).toEqual(['bob', 'chloe', 'david']);
  });

  it('CA25 — (logic part) undoing the removal of David puts him back in 4th position', async () => {
    const { removeParticipantWithUndo, undoRemoval } = await load();
    const r = removeParticipantWithUndo(makeS(), 'david', 1_000_000);
    expect(r.pending!.message).toBe('Participant retiré : David.');
    const restored = undoRemoval(r.pending, r.state, 1_001_000);
    expect(restored!.participants.map((x: Participant) => x.id)).toEqual(['alice', 'bob', 'chloe', 'david']);
    expect(restored!.participants[3]).toEqual(DAVID);
  });
});

describe('non-regression (#9)', () => {
  it('CA26 — removeParticipant and the reference balances are unchanged', () => {
    const S = makeS();
    const balances = computeBalances(S.participants, S.expenses);
    expect(balances).toEqual(S_BALANCES);
    expect(computeSettlements(balances)).toEqual(S_SETTLEMENTS);
    expect(removeParticipant(S, 'alice')).toEqual({
      participants: [BOB, CHLOE, DAVID],
      expenses: [
        { id: 'e2', label: 'Essence', amountCents: 4500, payerId: 'bob', participantIds: ['bob', 'chloe'] },
        { id: 'e4', label: 'Taxi', amountCents: 1200, payerId: 'chloe', participantIds: ['bob', 'chloe'] },
      ],
    });
  });
});
