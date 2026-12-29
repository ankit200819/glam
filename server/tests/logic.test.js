// Run: npm test   (fast DB-free unit, model, magic-byte & middleware checks)
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.JWT_SECRET = 'x'.repeat(48);
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_secret_12345';

const { createApp } = await import('../src/app.js');
const { safeEqual, slugify } = await import('../src/utils/helpers.js');
const { hasValidImageMagicBytes } = await import('../src/middleware/common.js');
const { signCloudinaryParams, uploadOriginalToCloudinary } = await import('../src/utils/cloudinary.js');
const { sanitizeCouponCode, computeOrderCommission } = await import('../src/utils/pricing.js');
const { env } = await import('../src/config/env.js');
const { default: User } = await import('../src/models/User.js');
const { default: Product } = await import('../src/models/Product.js');
const { default: Order } = await import('../src/models/Order.js');

const app = createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => {
  server.closeAllConnections?.();
  server.close();
});

const call = (path, opts = {}) =>
  fetch(base + path, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', ...(opts.headers || {}) },
  });

test('health endpoint + hardened security headers', async () => {
  const r = await call('/api/health');
  assert.equal(r.status, 200);
  const csp = r.headers.get('content-security-policy');
  assert.ok(csp && csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"));
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(r.headers.get('permissions-policy')?.includes('camera=()'));
  assert.equal(r.headers.get('x-powered-by'), null);
  const body = await r.json();
  assert.equal(body.status, 'ok');
  assert.equal(typeof body.uptime, 'number');
});

test('CSRF header required on state-changing requests', async () => {
  const r = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(r.status, 403);
});

test('validation rejects weak registration and invalid ObjectId params', async () => {
  const r = await call('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'A', email: 'bad', password: '123' }),
  });
  assert.equal(r.status, 400);
  const j = await r.json();
  assert.ok(j.details.length >= 2);

  const badSlug = await call('/api/products/bad$slug!');
  assert.equal(badSlug.status, 400);
});

test('protected + admin routes need auth', async () => {
  for (const p of [
    '/api/orders/mine',
    '/api/admin/stats',
    '/api/wishlist',
    '/api/admin/messages',
    '/api/admin/influencers',
    '/api/admin/coupons',
    '/api/admin/commissions/ledger',
    '/api/admin/audit-logs',
  ]) {
    assert.equal((await call(p)).status, 401, p);
  }
});

test('NoSQL operator injection in login is rejected/sanitised', async () => {
  const r = await call('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: { $ne: '' }, password: { $ne: '' } }),
  });
  assert.equal(r.status, 400);
});

test('razorpay webhook rejects bad signature, accepts good one', async () => {
  const body = JSON.stringify({ event: 'ping' });
  const bad = await fetch(base + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'nope' },
    body,
  });
  assert.equal(bad.status, 400);
  const sig = crypto.createHmac('sha256', 'whsec_test_secret_12345').update(body).digest('hex');
  const ok = await fetch(base + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig },
    body,
  });
  assert.equal(ok.status, 200);
});

test('image magic-byte inspector accepts JPEG/PNG/WEBP and rejects spoofed HTML/SVG', () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
  const html = Buffer.from('<script>alert(1)</script>');
  const svg = Buffer.from('<svg onload="alert(1)"></svg>');

  assert.equal(hasValidImageMagicBytes(jpg), 'image/jpeg');
  assert.equal(hasValidImageMagicBytes(png), 'image/png');
  assert.equal(hasValidImageMagicBytes(webp), 'image/webp');
  assert.equal(hasValidImageMagicBytes(html), false);
  assert.equal(hasValidImageMagicBytes(svg), false);
});

test('helpers & models: slug, discount, order number, sensitive fields never serialised', async () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(slugify('Pink Crystal Earrings!'), 'pink-crystal-earrings');

  const p = new Product({ name: 'Test Ring', category: 'Rings', price: 800, mrp: 1000 });
  await p.validate();
  assert.match(p.slug, /^test-ring-/);
  assert.equal(p.discountPercent, 20);

  const o = new Order({
    user: new (await import('mongoose')).default.Types.ObjectId(),
    items: [{ product: p._id, price: 1, qty: 1 }],
    totalPrice: 1,
    paymentMethod: 'cod',
  });
  await o.validate();
  assert.match(o.orderNo, /^GLM-\d{8}-[A-Z0-9]{5}$/);

  const u = new User({
    name: 'Aa',
    email: 'a@b.co',
    password: 'secret123',
    refreshTokenHash: 'hash123',
    tokenVersion: 3,
  });
  const json = u.toJSON();
  assert.equal(json.password, undefined);
  assert.equal(json.refreshTokenHash, undefined);
  assert.equal(json.tokenVersion, undefined);

  // Alphanumeric coupon sanitization & fixed entire-order commission rule
  assert.equal(sanitizeCouponCode('  glam10 '), 'GLAM10');
  assert.throws(() => sanitizeCouponCode('GLAM$10'));
  assert.throws(() => sanitizeCouponCode('GLAM-10'));
  assert.throws(() => sanitizeCouponCode({ $ne: '' }));
  const comm = computeOrderCommission(
    [
      { price: 1000, qty: 1, product: { commissionPercent: 10 } },
      { price: 2000, qty: 2, product: { commissionPercent: 15 } },
    ],
    true
  );
  assert.equal(comm, 700);
  assert.equal(computeOrderCommission([{ price: 1000, qty: 1, product: { commissionPercent: 10 } }], false), 0);
});

test('Cloudinary signing & original-image upload + temp cleanup', async () => {
  // Official Cloudinary SHA-1 signature spec check
  const sig = signCloudinaryParams({ folder: 'glamarc/products', timestamp: 1700000000 }, 'my_api_secret');
  const expected = crypto.createHash('sha1').update('folder=glamarc/products&timestamp=1700000000my_api_secret').digest('hex');
  assert.equal(sig, expected);

  // Mocked Cloudinary upload preserves original bytes, returns secure_url, and deletes temp disk file
  const fs = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');
  const tmpFile = path.join(os.tmpdir(), `glam-cld-test-${Date.now()}.png`);
  const originalBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
  await fs.writeFile(tmpFile, originalBytes);

  env.CLOUDINARY_CLOUD_NAME = 'demo-glamarc';
  env.CLOUDINARY_API_KEY = '1234567890';
  env.CLOUDINARY_API_SECRET = 'super_secret_cld';
  try {
    let calledUrl = '';
    let receivedSize = 0;
    const fakeFetch = async (url, opts) => {
      calledUrl = url;
      const uploadedBlob = opts.body.get('file');
      receivedSize = uploadedBlob.size;
      return {
        ok: true,
        json: async () => ({ secure_url: 'https://res.cloudinary.com/demo-glamarc/image/upload/v1/glamarc/products/orig.png' }),
      };
    };
    const url = await uploadOriginalToCloudinary(
      { path: tmpFile, filename: 'orig.png', originalname: 'orig.png', mimetype: 'image/png' },
      fakeFetch
    );
    assert.equal(calledUrl, 'https://api.cloudinary.com/v1_1/demo-glamarc/image/upload');
    assert.equal(receivedSize, originalBytes.length, 'Original image bytes must be uploaded untouched');
    assert.equal(url, 'https://res.cloudinary.com/demo-glamarc/image/upload/v1/glamarc/products/orig.png');
    await assert.rejects(() => fs.access(tmpFile), 'Temp local file must be cleaned up after Cloudinary upload');
  } finally {
    env.CLOUDINARY_CLOUD_NAME = '';
    env.CLOUDINARY_API_KEY = '';
    env.CLOUDINARY_API_SECRET = '';
  }
});
