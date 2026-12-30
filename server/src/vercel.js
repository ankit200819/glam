import mongoose from 'mongoose';
import { createApp } from './app.js';

let appInstance = null;

async function ensureConnected() {
  if (mongoose.connection.readyState === 1) return;
  if (mongoose.connection.readyState === 0) globalThis.__glamarcMongoPromise = null;
  const uri = process.env.MONGO_URI;
  if (!uri || uri.includes('127.0.0.1') || uri.includes('localhost')) {
    throw new Error('MONGO_URI must be set to a cloud MongoDB URI (e.g. MongoDB Atlas) in Vercel Environment Variables.');
  }
  if (!globalThis.__glamarcMongoPromise) {
    mongoose.set('strictQuery', true);
    globalThis.__glamarcMongoPromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 8000 })
      .catch((err) => {
        globalThis.__glamarcMongoPromise = null;
        throw err;
      });
  }
  await globalThis.__glamarcMongoPromise;
}

export default async function vercelHandler(req, res) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return res.status(503).json({
      success: false,
      message: 'Backend env not configured on Vercel yet: add MONGO_URI and JWT_SECRET (min 32 chars) in Vercel Project Settings -> Environment Variables.',
    });
  }
  try {
    await ensureConnected();
    if (!appInstance) appInstance = createApp();
    return appInstance(req, res);
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: err?.message || 'Database connection unavailable',
    });
  }
}
