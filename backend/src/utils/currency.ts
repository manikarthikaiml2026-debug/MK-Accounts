/**
 * Exact monetary utilities using integer paise to prevent floating-point drift.
 * 1 Rupee = 100 paise.
 */
export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Number((paise / 100).toFixed(2));
}

/**
 * Formats a number in the Indian numbering system (e.g., 1780327 -> "₹17,80,327").
 */
export function formatINRFromPaise(
  paise: number,
  options: { showDecimals?: boolean; includeSymbol?: boolean } = {}
): string {
  const { showDecimals = false, includeSymbol = true } = options;
  const rupees = paise / 100;
  const isNegative = rupees < 0;
  const absVal = Math.abs(rupees);

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(showDecimals ? absVal : Math.round(absVal));

  const symbol = includeSymbol ? '₹' : '';
  return `${isNegative ? '-' : ''}${symbol}${formatted}`;
}
