import { Bill } from '../models';
import { getOrCreateSettings } from './settingsService';

/**
 * Generates the next editable Bill Number using ONE fast batch query instead of 50 sequential round-trips.
 */
export async function peekNextBillNumber(): Promise<string> {
  const settings = await getOrCreateSettings();
  const startSeq = settings.nextBillSequence || 1;
  const prefix = (settings.billNumberPrefix || '').toUpperCase();

  const candidates = Array.from({ length: 50 }, (_, i) => `${prefix}${startSeq + i}`);
  const takenDocs = await Bill.find({ billNumber: { $in: candidates } })
    .select('billNumber')
    .lean();
  const taken = new Set(takenDocs.map((d) => d.billNumber));

  for (const candidate of candidates) {
    if (!taken.has(candidate)) return candidate;
  }

  return `${prefix}${Date.now()}`;
}

/**
 * Advances Settings.nextBillSequence if the saved numeric bill number >= current sequence.
 */
export async function bumpBillSequenceIfNeeded(billNumber: string): Promise<void> {
  const settings = await getOrCreateSettings();
  const prefix = settings.billNumberPrefix || '';
  const raw =
    prefix && billNumber.toUpperCase().startsWith(prefix.toUpperCase())
      ? billNumber.slice(prefix.length)
      : billNumber;
  const num = Number.parseInt(raw, 10);
  if (Number.isInteger(num) && num >= settings.nextBillSequence) {
    settings.nextBillSequence = num + 1;
    await settings.save();
  }
}
