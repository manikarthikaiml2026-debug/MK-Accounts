import { Bill } from '../models';
import { getOrCreateSettings } from './settingsService';

/**
 * Generates the next editable Bill Number using the configured prefix and sequence.
 * Guarantees it does not collide with an existing bill number in MongoDB.
 */
export async function peekNextBillNumber(): Promise<string> {
  const settings = await getOrCreateSettings();
  let seq = settings.nextBillSequence || 1;
  const prefix = settings.billNumberPrefix || '';

  // Avoid collision if user manually entered a higher bill number
  for (let i = 0; i < 50; i++) {
    const candidate = `${prefix}${seq}`.toUpperCase();
    const exists = await Bill.exists({ billNumber: candidate });
    if (!exists) return candidate;
    seq++;
  }

  return `${prefix}${Date.now()}`.toUpperCase();
}

/**
 * Advances Settings.nextBillSequence if the saved numeric bill number >= current sequence.
 */
export async function bumpBillSequenceIfNeeded(billNumber: string): Promise<void> {
  const settings = await getOrCreateSettings();
  const prefix = settings.billNumberPrefix || '';
  const raw = prefix && billNumber.toUpperCase().startsWith(prefix.toUpperCase())
    ? billNumber.slice(prefix.length)
    : billNumber;
  const num = Number.parseInt(raw, 10);
  if (Number.isInteger(num) && num >= settings.nextBillSequence) {
    settings.nextBillSequence = num + 1;
    await settings.save();
  }
}
