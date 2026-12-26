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

/**
 * Formats a typed rupee string live using Indian numbering commas:
 * last 3 digits, then every 2 digits (e.g., "2814375" -> "28,14,375").
 * Preserves an optional leading '-' and up to 2 decimal places while typing.
 */
export function formatIndianNumberInput(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const isNegative = trimmed.startsWith('-');
  const cleaned = trimmed.replace(/[^0-9.]/g, '');
  if (!cleaned) return isNegative ? '-' : '';

  const parts = cleaned.split('.');
  const intRaw = parts[0].replace(/^0+(?=\d)/, '');
  const hasDot = parts.length > 1;
  const decRaw = hasDot ? parts.slice(1).join('').slice(0, 2) : '';

  let grouped = intRaw;
  if (intRaw.length > 3) {
    const lastThree = intRaw.slice(-3);
    const rest = intRaw.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${lastThree}`;
  }

  return `${isNegative ? '-' : ''}${grouped}${hasDot ? `.${decRaw}` : ''}`;
}

/**
 * Parses a comma-formatted numeric string cleanly to a JS number (0 if empty/invalid).
 */
export function parseNumberInput(raw: string | number): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function formatWeight(kg: number, precision = 1): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${safe.toFixed(precision)} kg`;
}

/**
 * Displays any Date/ISO string in DD/MM/YYYY format (e.g., 26/12/2026).
 */
export function formatDisplayDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function toISODateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date as DD/MM/YYYY for text input fields.
 */
export function toDMYDateInput(date: Date): string {
  return formatDisplayDate(date);
}

/**
 * Auto-formats typed date digits into DD/MM/YYYY (e.g., "26122026" -> "26/12/2026").
 */
export function formatDateInputMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Parses DD/MM/YYYY (or DD-MM-YYYY or YYYY-MM-DD) into strict YYYY-MM-DD for the backend API.
 * Returns null if the date is invalid (e.g., 32/13/2026).
 */
export function parseDMYToISO(value: string): string | null {
  const v = value.trim();
  if (!v) return null;

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = new Date(`${v}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : v;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const m = v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}
