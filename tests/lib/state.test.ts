import { describe, expect, it } from 'vitest';
import {
  deserializeState,
  emptyState,
  removeParticipant,
  serializeState,
  type AppState,
} from '../../src/lib/state';

const state: AppState = {
  participants: [
    { id: 'alice', name: 'Alice' },
    { id: 'bob', name: 'Bob' },
  ],
  expenses: [
    { id: 'e1', label: 'Resto', amountCents: 3000, payerId: 'alice', participantIds: ['alice', 'bob'] },
    { id: 'e2', label: 'Taxi', amountCents: 1000, payerId: 'bob', participantIds: ['alice', 'bob'] },
  ],
};

describe('state persistence', () => {
  it('round-trips through serialization', () => {
    expect(deserializeState(serializeState(state))).toEqual(state);
  });

  it('falls back to an empty state for missing or broken data', () => {
    expect(deserializeState(null)).toEqual(emptyState());
    expect(deserializeState('not json')).toEqual(emptyState());
    expect(deserializeState('{"participants": 42}')).toEqual(emptyState());
  });
});

describe('removeParticipant', () => {
  it('removes the participant, the expenses they paid and their shares', () => {
    expect(removeParticipant(state, 'bob')).toEqual({
      participants: [{ id: 'alice', name: 'Alice' }],
      expenses: [
        { id: 'e1', label: 'Resto', amountCents: 3000, payerId: 'alice', participantIds: ['alice'] },
      ],
    });
  });
});
