const euroFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
});

/** Formats an amount in cents as French euros, e.g. 1250 -> "12,50 €". */
export function formatCents(amountCents: number): string {
  return euroFormatter.format(amountCents / 100);
}

/**
 * Parses a user-typed euro amount into cents.
 * Accepts "12", "12,5", "12.50", "1 234,56" or "12,50 €".
 * Returns null when the input is not a valid positive amount.
 */
export function parseEuros(input: string): number | null {
  const normalized = input
    .replace(/[\s  €]/g, '')
    .replace(',', '.');

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return cents > 0 ? cents : null;
}
