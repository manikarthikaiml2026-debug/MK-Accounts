import { Settings, type ISettings } from '../models';
import { env } from '../config/env';

let cachedSettings: ISettings | null = null;
let cacheExpiresAt = 0;
const SETTINGS_CACHE_TTL_MS = 60_000;

export function invalidateSettingsCache(): void {
  cachedSettings = null;
  cacheExpiresAt = 0;
}

/**
 * Fetches global settings singleton with a 60s in-memory cache per warm serverless instance.
 * Ensures APARNA SEA FOODS / 37AQFPM9201L1ZK branding and defaultExpenseTreatment = 'add'.
 */
export async function getOrCreateSettings(forceRefresh = false): Promise<ISettings> {
  if (!forceRefresh && cachedSettings && Date.now() < cacheExpiresAt) {
    return cachedSettings;
  }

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
      defaultExpenseTreatment: 'add',
    });
    cachedSettings = settings;
    cacheExpiresAt = Date.now() + SETTINGS_CACHE_TTL_MS;
    return settings;
  }

  let dirty = false;
  if (settings.businessName === 'M.K. Fisheries' || settings.gstin === '29ANOPB3353L1ZO') {
    settings.appName = 'APARNA SEA FOODS';
    settings.businessName = 'APARNA SEA FOODS';
    settings.businessSubtitle = '';
    settings.businessAddress = '';
    settings.gstin = '37AQFPM9201L1ZK';
    settings.contactPhone = '';
    dirty = true;
  }
  if (settings.defaultExpenseTreatment !== 'add') {
    settings.defaultExpenseTreatment = 'add';
    dirty = true;
  }

  if (dirty) {
    await settings.save();
  }

  cachedSettings = settings;
  cacheExpiresAt = Date.now() + SETTINGS_CACHE_TTL_MS;
  return settings;
}
