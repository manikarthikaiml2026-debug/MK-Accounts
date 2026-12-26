import { createApp } from './app';
import { connectDB, disconnectDB } from './config/db';
import { env } from './config/env';
import { getOrCreateSettings } from './services/settingsService';

async function bootstrap() {
  const app = createApp();

  await connectDB();
  await getOrCreateSettings();

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`🚀 ${env.DEFAULT_APP_NAME} API running on http://localhost:${env.PORT}/api`);
    console.log(`📋 Health check: http://localhost:${env.PORT}/api/health`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
