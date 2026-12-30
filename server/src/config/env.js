import 'dotenv/config';
import crypto from 'crypto';

const bool = (v, d = false) => (v === undefined ? d : String(v).toLowerCase() === 'true');
const num = (v, d) => (v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET || '';

function parseCloudinaryUrl(raw) {
  if (!raw || !raw.startsWith('cloudinary://')) return {};
  try {
    const u = new URL(raw);
    return {
      apiKey: decodeURIComponent(u.username),
      apiSecret: decodeURIComponent(u.password),
      cloudName: u.hostname,
    };
  } catch {
    return {};
  }
}
const cldUrl = parseCloudinaryUrl(process.env.CLOUDINARY_URL);

export const env = {
  NODE_ENV,
  isProd,
  PORT: num(process.env.PORT, 5000),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/glamarc',
  JWT_SECRET: jwtSecret,
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET ||
    (jwtSecret ? crypto.createHmac('sha256', jwtSecret).update('glamarc-refresh-key-v1').digest('hex') : ''),
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_SECURE: bool(process.env.COOKIE_SECURE, isProd),
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE || 'lax',
  FORCE_HTTPS: bool(process.env.FORCE_HTTPS, isProd),
  CLIENT_URLS: [
    ...(process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      .filter(Boolean)
      .map((h) => (h.startsWith('http') ? h : `https://${h}`)),
  ].filter(Boolean),
  SERVER_URL: process.env.SERVER_URL || 'http://localhost:5000',
  SERVE_CLIENT: bool(process.env.SERVE_CLIENT, false),
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  PAYMENT_MOCK: !isProd && bool(process.env.PAYMENT_MOCK, false),
  FREE_SHIPPING_MIN: num(process.env.FREE_SHIPPING_MIN, 999),
  SHIPPING_FEE: num(process.env.SHIPPING_FEE, 79),
  COD_ENABLED: bool(process.env.COD_ENABLED, true),
  ADMIN_NAME: process.env.ADMIN_NAME || 'Glamarc Admin',
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'admin@glamarc.in',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || cldUrl.cloudName || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || cldUrl.apiKey || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || cldUrl.apiSecret || '',
  CLOUDINARY_FOLDER: process.env.CLOUDINARY_FOLDER || 'glamarc/products',
  SMTP_HOST: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  SMTP_PORT: num(process.env.SMTP_PORT, 465),
  SMTP_EMAIL: (process.env.SMTP_EMAIL || '').trim(),
  SMTP_APP_PASSWORD: (process.env.SMTP_APP_PASSWORD || '').trim(),
  SMTP_FROM_NAME: (process.env.SMTP_FROM_NAME || 'Glamarc').trim(),
  SENTRY_DSN: process.env.SENTRY_DSN || '',
};

export function assertEnv() {
  const problems = [];
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('change_me')) {
    problems.push('JWT_SECRET must be set to a strong random secret (min 32 chars)');
  }
  if (!env.MONGO_URI) problems.push('MONGO_URI must be set');
  if (!['lax', 'strict', 'none'].includes(env.COOKIE_SAMESITE)) {
    problems.push('COOKIE_SAMESITE must be lax, strict, or none');
  }
  if (env.COOKIE_SAMESITE === 'none' && !env.COOKIE_SECURE) {
    problems.push('COOKIE_SECURE must be true when COOKIE_SAMESITE=none');
  }
  if (isProd) {
    if (!env.COOKIE_SECURE) problems.push('COOKIE_SECURE must be true in production');
    if (env.CLIENT_URLS.includes('*')) problems.push('CLIENT_URL must not contain wildcard (*) in production');
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) problems.push('Razorpay keys are required in production');
    if (!env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_WEBHOOK_SECRET.startsWith('set_same_secret')) {
      problems.push('RAZORPAY_WEBHOOK_SECRET must be set to a strong secret in production');
    }
  }
  if (problems.length) {
    console.error('\n[ENV] Configuration problems:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
}

export const razorpayConfigured = () =>
  Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && !env.RAZORPAY_KEY_ID.includes('xxxx'));

export const cloudinaryConfigured = () =>
  Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST ?? env.SMTP_HOST ?? 'smtp.gmail.com').trim();
  const port = num(process.env.SMTP_PORT, env.SMTP_PORT || 465);
  const user = (process.env.SMTP_EMAIL ?? env.SMTP_EMAIL ?? '').trim();
  let pass = (process.env.SMTP_APP_PASSWORD ?? env.SMTP_APP_PASSWORD ?? '').trim();
  if (host.toLowerCase().includes('gmail.com')) pass = pass.replace(/\s+/g, '');
  const fromName = (process.env.SMTP_FROM_NAME ?? env.SMTP_FROM_NAME ?? 'Glamarc').trim() || 'Glamarc';
  const isPlaceholder =
    /^yourstore@/i.test(user) || /^your16charapppassword$/i.test(pass);
  return { host, port, user, pass, fromName, configured: Boolean(host && port && user && pass && !isPlaceholder) };
}
