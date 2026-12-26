import mongoose from 'mongoose';
import { env } from './env';

const globalForMongoose = globalThis as unknown as {
  __mongoosePromise?: Promise<typeof mongoose> | null;
};

let listenersAttached = false;

export async function connectDB(uri: string = env.MONGODB_URI): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.set('strictQuery', true);
    mongoose.connection.on('connected', () => {
      console.log('✅ MongoDB connected successfully');
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️ MongoDB disconnected');
      globalForMongoose.__mongoosePromise = null;
    });
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err.message);
      globalForMongoose.__mongoosePromise = null;
    });
  }

  if (!globalForMongoose.__mongoosePromise) {
    globalForMongoose.__mongoosePromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 6000,
        maxPoolSize: 5,
        autoIndex: env.NODE_ENV !== 'production',
      })
      .catch((err) => {
        globalForMongoose.__mongoosePromise = null;
        throw err;
      });
  }

  return globalForMongoose.__mongoosePromise;
}

export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    globalForMongoose.__mongoosePromise = null;
  }
}

export function getDBStatus(): 'connected' | 'connecting' | 'disconnected' {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    default:
      return 'disconnected';
  }
}
