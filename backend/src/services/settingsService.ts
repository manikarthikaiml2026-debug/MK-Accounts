import { Settings, type ISettings } from '../models';
import { env } from '../config/env';

/**
 * Fetches global settings singleton, creating it with configurable env defaults on first access.
 */
export async function getOrCreateSettings(): Promise<ISettings> {
  let settings = await Settings.findOne({ key: 'global' });
  if (!settings) {
    settings = await Settings.create({
      key: 'global',
      appName: env.DEFAULT_APP_NAME,
      businessName: env.DEFAULT_BUSINESS_NAME,
      businessSubtitle: env.DEFAULT_BUSINESS_SUBTITLE,
      businessAddress: env.DEFAULT_BUSINESS_ADDRESS,
      gstin: env.DEFAULT_GSTIN,
      contactPhone: env.DEFAULT_CONTACT_PHONE,
    });
  }
  return settings;
}
