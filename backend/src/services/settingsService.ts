import { Settings, type ISettings } from '../models';
import { env } from '../config/env';

/**
 * Fetches global settings singleton, creating it with configurable env defaults on first access.
 * Ensures APARNA SEA FOODS / 37AQFPM9201L1ZK branding and defaultExpenseTreatment = 'add'
 * without affecting any transaction records.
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
      defaultExpenseTreatment: 'add',
    });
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

  return settings;
}
