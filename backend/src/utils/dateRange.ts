export type DateRangePreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export interface ResolvedDateRange {
  preset: DateRangePreset;
  start: Date;
  end: Date;
  label: string;
}

/**
 * Resolves a preset or custom date range into UTC Date boundaries matching local business days.
 * Defaults to IST (+05:30) day boundaries so "Today" matches Karwar, India business hours.
 */
export function resolveDateRange(
  presetInput?: string,
  fromStr?: string,
  toStr?: string
): ResolvedDateRange {
  const preset: DateRangePreset = isValidPreset(presetInput) ? presetInput : 'today';

  // Compute current date parts in IST (Asia/Kolkata, UTC+05:30)
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth();
  const day = nowIst.getUTCDate();
  const weekday = nowIst.getUTCDay(); // 0=Sun..6=Sat

  const startOfIstDay = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endOfIstDay = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d, 23, 59, 59, 999) - IST_OFFSET_MS);

  switch (preset) {
    case 'yesterday':
      return {
        preset,
        start: startOfIstDay(year, month, day - 1),
        end: endOfIstDay(year, month, day - 1),
        label: 'Yesterday',
      };
    case 'week': {
      // Monday as start of business week
      const diffToMonday = weekday === 0 ? 6 : weekday - 1;
      return {
        preset,
        start: startOfIstDay(year, month, day - diffToMonday),
        end: endOfIstDay(year, month, day),
        label: 'This Week',
      };
    }
    case 'month':
      return {
        preset,
        start: startOfIstDay(year, month, 1),
        end: endOfIstDay(year, month, day),
        label: 'This Month',
      };
    case 'custom': {
      const fromDate = fromStr ? new Date(fromStr) : null;
      const toDate = toStr ? new Date(toStr) : null;
      if (fromDate && !Number.isNaN(fromDate.getTime()) && toDate && !Number.isNaN(toDate.getTime())) {
        const s = startOfIstDay(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate());
        const e = endOfIstDay(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate());
        return {
          preset,
          start: s <= e ? s : e,
          end: e >= s ? e : s,
          label: 'Custom Range',
        };
      }
      // Fallback to today if invalid custom dates provided
      return {
        preset: 'today',
        start: startOfIstDay(year, month, day),
        end: endOfIstDay(year, month, day),
        label: 'Today',
      };
    }
    case 'today':
    default:
      return {
        preset: 'today',
        start: startOfIstDay(year, month, day),
        end: endOfIstDay(year, month, day),
        label: 'Today',
      };
  }
}

function isValidPreset(value?: string): value is DateRangePreset {
  return value === 'today' || value === 'yesterday' || value === 'week' || value === 'month' || value === 'custom';
}
