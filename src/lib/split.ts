export function splitEqually(
  amountCents: number,
  participantIds: string[],
): Record<string, number> {
  const shares: Record<string, number> = {};
  if (participantIds.length === 0) return shares;

  const share = Math.floor(amountCents / participantIds.length);
  for (const id of participantIds) {
    shares[id] = share;
  }
  return shares;
}
