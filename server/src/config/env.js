import 'dotenv/config';

const bool = (v, d = false) => (v === undefined ? d : String(v).toLowerCase() === 'true');
const num = (v, d) => (v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

export const env = {
  NODE_ENV,
  isProd,
  PORT: num(process.env.PORT, 5000),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/glamarc',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_SECURE: bool(process.env.COOKIE_SECURE, isProd),
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE || 'lax',
  CLIENT_URLS: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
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
};

export function assertEnv() {
  const problems = [];
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) problems.push('JWT_SECRET must be set (min 32 chars)');
  if (isProd) {
    if (!env.COOKIE_SECURE) problems.push('COOKIE_SECURE must be true in production');
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) problems.push('Razorpay keys are required in production');
    if (!env.RAZORPAY_WEBHOOK_SECRET) problems.push('RAZORPAY_WEBHOOK_SECRET is required in production');
  }
  if (problems.length) {
    console.error('\n[ENV] Configuration problems:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
}

export const razorpayConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
