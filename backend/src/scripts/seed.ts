import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { User } from '../models';
import { getOrCreateSettings } from '../services/settingsService';

async function seed() {
  await connectDB();

  const settings = await getOrCreateSettings();
  console.log(`✅ Settings ready: ${settings.appName} — ${settings.businessName}`);

  const existingAdmin = await User.findOne({
    $or: [{ email: env.SEED_ADMIN_EMAIL.toLowerCase() }, { phone: env.SEED_ADMIN_PHONE }],
  });

  if (existingAdmin) {
    console.log(`ℹ️ Admin user already exists (${existingAdmin.email || existingAdmin.phone}). Skipping.`);
  } else {
    const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
    const admin = await User.create({
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL.toLowerCase(),
      phone: env.SEED_ADMIN_PHONE,
      passwordHash,
      role: 'admin',
      isActive: true,
    });
    console.log(`✅ Seeded initial admin user: ${admin.email} / ${admin.phone}`);
    console.log('⚠️ Remember to change the default password after logging in!');
  }

  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('❌ Seed failed:', err);
  await disconnectDB();
  process.exit(1);
});
