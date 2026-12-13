import type { Transfer } from './types';

interface Position {
  id: string;
  amountCents: number;
}

/**
 * Turns balances into a short list of transfers.
 * Greedy: repeatedly matches the biggest debtor with the biggest creditor.
 */
export function computeSettlements(balances: Record<string, number>): Transfer[] {
  const creditors: Position[] = [];
  const debtors: Position[] = [];

  for (const [id, balance] of Object.entries(balances)) {
    if (balance > 0) creditors.push({ id, amountCents: balance });
    if (balance < 0) debtors.push({ id, amountCents: -balance });
  }

  const byAmountDesc = (a: Position, b: Position) => b.amountCents - a.amountCents;
  const transfers: Transfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmountDesc);
    debtors.sort(byAmountDesc);

    const creditor = creditors[0];
    const debtor = debtors[0];
    const amountCents = Math.min(creditor.amountCents, debtor.amountCents);

    transfers.push({ fromId: debtor.id, toId: creditor.id, amountCents });

    creditor.amountCents -= amountCents;
    debtor.amountCents -= amountCents;
    if (creditor.amountCents === 0) creditors.shift();
    if (debtor.amountCents === 0) debtors.shift();
  }

  return transfers;
}
