const { createApp } = require('../backend/dist/app');
const { connectDB } = require('../backend/dist/config/db');
const { getOrCreateSettings } = require('../backend/dist/services/settingsService');

const app = createApp();
let settingsInitialized = false;

/**
 * Vercel Serverless Function entry point for all /api/* routes.
 * Reuses the cached Mongoose connection on warm invocations and reconnects automatically if dropped.
 */
module.exports = async (req, res) => {
  try {
    await connectDB();
    if (!settingsInitialized) {
      await getOrCreateSettings();
      settingsInitialized = true;
    }
    return app(req, res);
  } catch (err) {
    settingsInitialized = false;
    console.error('Vercel API init error:', err);
    return res.status(500).json({
      success: false,
      error: {
        message: 'Database connection failed. Please check MONGODB_URI and Atlas network access.',
        code: 'DB_INIT_ERROR',
      },
    });
  }
};
