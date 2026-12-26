/**
 * Formats integer paise into Indian Rupees with Indian digit grouping (e.g., ₹17,80,327).
 */
export function formatINR(paise: number, options: { showDecimals?: boolean } = {}): string {
  const { showDecimals = false } = options;
  const safePaise = Number.isFinite(paise) ? paise : 0;
  const rupees = safePaise / 100;
  const isNegative = rupees < 0;
  const absVal = Math.abs(rupees);

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(showDecimals ? absVal : Math.round(absVal));

  return `${isNegative ? '-' : ''}₹${formatted}`;
}

export function formatWeight(kg: number, precision = 1): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${safe.toFixed(precision)} kg`;
}

export function formatDisplayDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toISODateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}
