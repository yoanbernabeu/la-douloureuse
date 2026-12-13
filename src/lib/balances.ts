import { splitEqually } from './split';
import type { Expense, Participant } from './types';

/**
 * Computes each participant's balance in cents:
 * what they paid minus what they owe.
 * Positive = the group owes them money; negative = they owe the group.
 */
export function computeBalances(
  participants: Participant[],
  expenses: Expense[],
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const participant of participants) {
    balances[participant.id] = 0;
  }

  for (const expense of expenses) {
    if (expense.payerId in balances) {
      balances[expense.payerId] += expense.amountCents;
    }
    const shares = splitEqually(expense.amountCents, expense.participantIds, expense.payerId);
    for (const [id, share] of Object.entries(shares)) {
      if (id in balances) {
        balances[id] -= share;
      }
    }
  }

  return balances;
}
