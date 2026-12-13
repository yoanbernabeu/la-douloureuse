import type { Expense, Participant } from './types';

export interface AppState {
  participants: Participant[];
  expenses: Expense[];
}

export function emptyState(): AppState {
  return { participants: [], expenses: [] };
}

export function serializeState(state: AppState): string {
  return JSON.stringify(state);
}

/** Reads a stored state, falling back to an empty one if it is missing or invalid. */
export function deserializeState(raw: string | null): AppState {
  if (!raw) return emptyState();
  try {
    const data = JSON.parse(raw) as Partial<AppState>;
    if (!Array.isArray(data.participants) || !Array.isArray(data.expenses)) {
      return emptyState();
    }
    return { participants: data.participants, expenses: data.expenses };
  } catch {
    return emptyState();
  }
}

/** Removes a participant and every expense they paid; drops them from shared expenses. */
export function removeParticipant(state: AppState, participantId: string): AppState {
  return {
    participants: state.participants.filter((p) => p.id !== participantId),
    expenses: state.expenses
      .filter((e) => e.payerId !== participantId)
      .map((e) => ({
        ...e,
        participantIds: e.participantIds.filter((id) => id !== participantId),
      }))
      .filter((e) => e.participantIds.length > 0),
  };
}
