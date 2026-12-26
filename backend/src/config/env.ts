import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .default('mongodb://127.0.0.1:27017/mk_fisheries_accounts'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev_only_mk_fisheries_accounts_secret_key_change_me'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('*'),
  SEED_ADMIN_NAME: z.string().default('Admin'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@mkfisheries.local'),
  SEED_ADMIN_PHONE: z.string().default('9019411439'),
  SEED_ADMIN_PASSWORD: z.string().min(6).default('ChangeMe@123'),
  DEFAULT_APP_NAME: z.string().default('Accounts'),
  DEFAULT_BUSINESS_NAME: z.string().default('M.K. Fisheries'),
  DEFAULT_BUSINESS_SUBTITLE: z.string().default('Unit of M K Enterprises'),
  DEFAULT_BUSINESS_ADDRESS: z.string().default('KARWAR - 581 301.'),
  DEFAULT_GSTIN: z.string().default('29ANOPB3353L1ZO'),
  DEFAULT_CONTACT_PHONE: z.string().default('9019411439'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production' && env.JWT_SECRET.startsWith('dev_only_')) {
  console.error('❌ Production mode requires a custom JWT_SECRET environment variable.');
  process.exit(1);
}
