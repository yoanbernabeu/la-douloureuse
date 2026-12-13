import { removeParticipant, serializeState, type AppState } from './state';

/** How long the undo offer stays available after a participant is removed. */
export const UNDO_DELAY_MS = 10_000;

export interface RemovalImpact {
  /** Expenses deleted by the removal. */
  deletedExpenses: number;
  /** Kept expenses whose split changes. */
  resplitExpenses: number;
}

export interface PendingRemoval {
  /** Deep copy of the state just before the removal. */
  before: AppState;
  /** State produced by the removal (the one that is saved). */
  after: AppState;
  /** Text shown in the undo bar. */
  message: string;
  /** Time (ms) from which the removal can no longer be undone. */
  expiresAt: number;
}

function cloneState(state: AppState): AppState {
  return structuredClone(state);
}

/** Counts what removeParticipant would delete and re-split, without changing the state. */
export function getRemovalImpact(state: AppState, participantId: string): RemovalImpact {
  let deletedExpenses = 0;
  let resplitExpenses = 0;
  for (const expense of state.expenses) {
    const shared = expense.participantIds.includes(participantId);
    const remaining = expense.participantIds.filter((id) => id !== participantId).length;
    if (expense.payerId === participantId || remaining === 0) {
      deletedExpenses += 1;
    } else if (shared) {
      resplitExpenses += 1;
    }
  }
  return { deletedExpenses, resplitExpenses };
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Builds the plain-text message of the undo bar. The name is not escaped. */
export function formatRemovalMessage(name: string, impact: RemovalImpact): string {
  const parts: string[] = [];
  if (impact.deletedExpenses > 0) {
    parts.push(plural(impact.deletedExpenses, 'dépense supprimée', 'dépenses supprimées'));
  }
  if (impact.resplitExpenses > 0) {
    parts.push(
      plural(impact.resplitExpenses, 'dépense répartie autrement', 'dépenses réparties autrement'),
    );
  }
  const head = `Participant retiré : ${name}.`;
  return parts.length > 0 ? `${head} ${parts.join(', ')}.` : head;
}

/** Removes a participant and returns an undo offer, or null if the id is unknown. */
export function removeParticipantWithUndo(
  state: AppState,
  participantId: string,
  now: number,
): { state: AppState; pending: PendingRemoval | null } {
  const participant = state.participants.find((p) => p.id === participantId);
  if (!participant) {
    return { state: cloneState(state), pending: null };
  }
  const after = removeParticipant(state, participantId);
  const message = formatRemovalMessage(participant.name, getRemovalImpact(state, participantId));
  return {
    state: after,
    pending: {
      before: cloneState(state),
      after: cloneState(after),
      message,
      expiresAt: now + UNDO_DELAY_MS,
    },
  };
}

/** True while the offer is still running and nothing has changed since the removal. */
export function canUndo(pending: PendingRemoval | null, current: AppState, now: number): boolean {
  return (
    pending !== null &&
    now < pending.expiresAt &&
    serializeState(current) === serializeState(pending.after)
  );
}

/** Returns a copy of the state before the removal, or null if it can no longer be undone. */
export function undoRemoval(
  pending: PendingRemoval | null,
  current: AppState,
  now: number,
): AppState | null {
  if (pending === null || !canUndo(pending, current, now)) return null;
  return cloneState(pending.before);
}
