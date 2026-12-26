const { createApp } = require('../backend/dist/app');
const { connectDB } = require('../backend/dist/config/db');
const { getOrCreateSettings } = require('../backend/dist/services/settingsService');

const app = createApp();
let initPromise = null;

/**
 * Vercel Serverless Function entry point for all /api/* routes.
 * Reuses the MongoDB connection across warm invocations.
 */
module.exports = async (req, res) => {
  try {
    if (!initPromise) {
      initPromise = connectDB()
        .then(() => getOrCreateSettings())
        .catch((err) => {
          initPromise = null;
          throw err;
        });
    }
    await initPromise;
    return app(req, res);
  } catch (err) {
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
