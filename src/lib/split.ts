/**
 * Splits an amount in cents equally between participants.
 * Each participant gets floor(amount / n); the remaining cents go, one each,
 * to the first participants in list order, skipping the payer. The shares
 * always add up to the amount, and the split is stable for a given expense.
 */
export function splitEqually(
  amountCents: number,
  participantIds: string[],
  payerId?: string,
): Record<string, number> {
  const shares: Record<string, number> = {};
  if (participantIds.length === 0) return shares;

  const baseShare = Math.floor(amountCents / participantIds.length);
  let remainder = amountCents % participantIds.length;
  for (const id of participantIds) {
    shares[id] = baseShare;
  }
  for (const id of participantIds) {
    if (remainder === 0) break;
    if (id === payerId) continue;
    shares[id] += 1;
    remainder -= 1;
  }
  return shares;
}
