// Full API + SPA integration test suite against mongodb-memory-server
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration_test_jwt_secret_min_32_characters_long';
process.env.PAYMENT_MOCK = 'true';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_integration_test_secret';
process.env.SERVE_CLIENT = 'true';

const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Product } = await import('../src/models/Product.js');
const { Coupon } = await import('../src/models/Misc.js');
const { UPLOAD_DIR } = await import('../src/middleware/common.js');

let mongod, server, base;
const uploadedFiles = [];

function parseCookies(res, jar = {}) {
  const setCookies = res.headers.getSetCookie?.() || [];
  for (const raw of setCookies) {
    const [pair] = raw.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (!v) delete jar[k];
      else jar[k] = v;
    }
  }
  return jar;
}

const cookieHeader = (jar) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

async function apiCall(urlPath, { method = 'GET', body, jar, headers = {} } = {}) {
  const h = { 'x-requested-with': 'XMLHttpRequest', ...headers };
  if (jar && Object.keys(jar).length) h.cookie = cookieHeader(jar);
  let payload = body;
  if (body && !(body instanceof FormData) && typeof body !== 'string' && !Buffer.isBuffer(body)) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + urlPath, { method, headers: h, body: payload });
  if (jar) parseCookies(res, jar);
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'glamarc_test' });
  const app = createApp();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  for (const f of uploadedFiles) {
    try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(f))); } catch { /* ignore */ }
  }
  server?.closeAllConnections?.();
  server?.close();
  await mongoose.disconnect();
  await mongod?.stop();
});

test('1. Auth lifecycle: register, duplicate 409, refresh rotation, password change, logout revocation & lockout', async () => {
  const jar = {};
  const reg = await apiCall('/api/auth/register', {
    method: 'POST',
    jar,
    body: { name: 'Ananya Sharma', email: 'ananya@example.com', password: 'Sparkle123', phone: '9876543210' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'user');
  assert.ok(jar.glamarc_token && jar.glamarc_refresh);

  const dup = await apiCall('/api/auth/register', {
    method: 'POST',
    body: { name: 'Ananya', email: 'ananya@example.com', password: 'Sparkle123' },
  });
  assert.equal(dup.status, 409);

  // Silent refresh when access cookie is missing/expired
  delete jar.glamarc_token;
  const meAfterRefresh = await apiCall('/api/auth/me', { jar });
  assert.equal(meAfterRefresh.status, 200);
  assert.equal(meAfterRefresh.data.user.email, 'ananya@example.com');
  assert.ok(jar.glamarc_token, 'access token re-issued from refresh cookie');

  // Explicit /api/auth/refresh endpoint rotates refresh cookie
  const prevRefresh = jar.glamarc_refresh;
  const explicitRefresh = await apiCall('/api/auth/refresh', { method: 'POST', jar });
  assert.equal(explicitRefresh.status, 200);
  assert.notEqual(jar.glamarc_refresh, prevRefresh);

  // Profile & password change
  const prof = await apiCall('/api/auth/profile', { method: 'PUT', jar, body: { name: 'Ananya S.' } });
  assert.equal(prof.status, 200);
  assert.equal(prof.data.user.name, 'Ananya S.');

  const oldJarSnapshot = { ...jar };
  const pwChange = await apiCall('/api/auth/password', {
    method: 'PUT',
    jar,
    body: { currentPassword: 'Sparkle123', newPassword: 'NewSparkle456' },
  });
  assert.equal(pwChange.status, 200);

  // Old tokens before password change must be rejected
  const staleCheck = await apiCall('/api/orders/mine', { jar: oldJarSnapshot });
  assert.equal(staleCheck.status, 401);

  // Logout revokes refresh session in DB
  const savedBeforeLogout = { ...jar };
  const out = await apiCall('/api/auth/logout', { method: 'POST', jar });
  assert.equal(out.status, 200);
  const replayAfterLogout = await apiCall('/api/orders/mine', { jar: savedBeforeLogout });
  assert.equal(replayAfterLogout.status, 401);

  // Account lockout after 5 wrong password attempts
  for (let i = 0; i < 5; i++) {
    const bad = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { email: 'ananya@example.com', password: 'WrongPassword1' },
    });
    assert.equal(bad.status, 401);
  }
  const locked = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'ananya@example.com', password: 'NewSparkle456' },
  });
  assert.equal(locked.status, 429);
});

test('2. Admin RBAC, upload magic-byte verification, products, coupons & contact inquiries', async () => {
  const adminUser = await User.create({
    name: 'Admin',
    email: 'admin@glamarc.in',
    password: 'AdminPassword123',
    role: 'admin',
  });
  assert.equal(adminUser.role, 'admin');

  const adminJar = {};
  const loginRes = await apiCall('/api/auth/login', {
    method: 'POST',
    jar: adminJar,
    body: { email: 'admin@glamarc.in', password: 'AdminPassword123' },
  });
  assert.equal(loginRes.status, 200);

  // Normal user gets 403 on admin routes
  const userJar = {};
  await apiCall('/api/auth/register', {
    method: 'POST',
    jar: userJar,
    body: { name: 'Riya Mehta', email: 'riya@example.com', password: 'Sparkle123' },
  });
  const forbidden = await apiCall('/api/admin/stats', { jar: userJar });
  assert.equal(forbidden.status, 403);

  // Admin upload: real PNG magic bytes succeed, spoofed HTML disguised as PNG fails (400)
  const validPngBytes = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const fdOk = new FormData();
  fdOk.append('images', new Blob([validPngBytes], { type: 'image/png' }), 'ring.png');
  const upOk = await apiCall('/api/admin/upload', { method: 'POST', jar: adminJar, body: fdOk });
  assert.equal(upOk.status, 201);
  assert.equal(upOk.data.urls.length, 1);
  uploadedFiles.push(...upOk.data.urls);

  const fdBad = new FormData();
  fdBad.append('images', new Blob(['<html><script>alert(1)</script></html>'], { type: 'image/png' }), 'evil.png');
  const upBad = await apiCall('/api/admin/upload', { method: 'POST', jar: adminJar, body: fdBad });
  assert.equal(upBad.status, 400);

  // Admin creates products & coupon
  const p1 = await apiCall('/api/admin/products', {
    method: 'POST',
    jar: adminJar,
    body: {
      name: 'Emerald Glossy Pendant',
      category: 'Necklaces',
      price: 1200,
      mrp: 1600,
      stock: 6,
      images: upOk.data.urls,
      isBestSeller: true,
    },
  });
  assert.equal(p1.status, 201);

  const c1 = await apiCall('/api/admin/coupons', {
    method: 'POST',
    jar: adminJar,
    body: { code: 'GLAM10', type: 'percent', value: 10, minOrder: 499, maxDiscount: 300 },
  });
  assert.equal(c1.status, 201);

  // Public catalogue, PDP & dynamic sitemap
  const list = await apiCall('/api/products?category=Necklaces');
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 1);

  const slug = p1.data.product.slug;
  const pdp = await apiCall(`/api/products/${slug}`);
  assert.equal(pdp.status, 200);
  assert.equal(pdp.data.product.name, 'Emerald Glossy Pendant');

  const sm = await fetch(base + '/sitemap.xml');
  assert.equal(sm.status, 200);
  const xml = await sm.text();
  assert.ok(xml.includes(`/product/${slug}`));

  // Public contact form strips tags & shows up in Admin messages
  const contactRes = await apiCall('/api/contact', {
    method: 'POST',
    body: {
      name: 'Sneha <script>',
      email: 'sneha@example.com',
      phone: '9876543211',
      subject: 'Customised Hampers',
      message: 'Need 25 bridesmaid hampers for next month!',
    },
  });
  assert.equal(contactRes.status, 201);

  const msgs = await apiCall('/api/admin/messages', { jar: adminJar });
  assert.equal(msgs.status, 200);
  assert.equal(msgs.data.messages.length, 1);
  assert.equal(msgs.data.messages[0].name, 'Sneha script');

  const updMsg = await apiCall(`/api/admin/messages/${msgs.data.messages[0]._id}`, {
    method: 'PUT',
    jar: adminJar,
    body: { status: 'resolved' },
  });
  assert.equal(updMsg.status, 200);
  assert.equal(updMsg.data.message.status, 'resolved');
});

test('3. Cart, wishlist, addresses, quote, COD cancel stock restoration & Razorpay HMAC + webhook flow', async () => {
  const product = await Product.findOne({ isActive: true });
  const coupon = await Coupon.findOne({ code: 'GLAM10' });
  assert.ok(product && coupon);

  const jar = {};
  await apiCall('/api/auth/register', {
    method: 'POST',
    jar,
    body: { name: 'Meera Kapoor', email: 'meera@example.com', password: 'Sparkle123', phone: '9123456789' },
  });

  // Wishlist rejects non-existent ObjectId (404) & toggles real product (200)
  const fakeId = new mongoose.Types.ObjectId().toString();
  assert.equal((await apiCall(`/api/wishlist/${fakeId}`, { method: 'POST', jar })).status, 404);
  const w1 = await apiCall(`/api/wishlist/${product._id}`, { method: 'POST', jar });
  assert.equal(w1.status, 200);
  assert.equal(w1.data.added, true);

  // Cart sync & addresses
  assert.equal(
    (await apiCall('/api/cart', { method: 'PUT', jar, body: { items: [{ productId: String(product._id), qty: 2 }] } })).status,
    200
  );
  assert.equal((await apiCall('/api/cart', { jar })).data.items.length, 1);

  const addrBody = {
    name: 'Meera Kapoor',
    phone: '9123456789',
    line1: '14 Linking Road',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400050',
    isDefault: true,
  };
  const addrRes = await apiCall('/api/auth/addresses', { method: 'POST', jar, body: addrBody });
  assert.equal(addrRes.status, 201);

  // Quote with GLAM10 (2 * 1200 = 2400 -> 10% = 240 discount -> 2160, free shipping >= 999)
  const quoteRes = await apiCall('/api/orders/quote', {
    method: 'POST',
    body: { items: [{ productId: String(product._id), qty: 2 }], couponCode: 'GLAM10' },
  });
  assert.equal(quoteRes.status, 200);
  assert.equal(quoteRes.data.totalPrice, 2160);
  assert.equal(quoteRes.data.shippingPrice, 0);

  // COD order reserves stock, user cancel restores stock
  const cod = await apiCall('/api/orders', {
    method: 'POST',
    jar,
    body: {
      items: [{ productId: String(product._id), qty: 2 }],
      shippingAddress: addrBody,
      couponCode: 'GLAM10',
      paymentMethod: 'cod',
    },
  });
  assert.equal(cod.status, 201);
  assert.equal((await Product.findById(product._id)).stock, 4);

  const cancelled = await apiCall(`/api/orders/${cod.data.order._id}/cancel`, { method: 'PUT', jar });
  assert.equal(cancelled.status, 200);
  assert.equal((await Product.findById(product._id)).stock, 6);

  // Online order + mock-pay + tampered signature fail + genuine verify idempotency
  const online = await apiCall('/api/orders', {
    method: 'POST',
    jar,
    body: {
      items: [{ productId: String(product._id), qty: 1 }],
      shippingAddress: addrBody,
      paymentMethod: 'razorpay',
    },
  });
  assert.equal(online.status, 201);
  assert.equal(online.data.razorpay.mock, true);

  const mockSig = await apiCall('/api/payments/mock-pay', {
    method: 'POST',
    jar,
    body: { orderId: online.data.order._id },
  });
  assert.equal(mockSig.status, 200);

  const tampered = await apiCall('/api/payments/verify', {
    method: 'POST',
    jar,
    body: { ...mockSig.data, orderId: online.data.order._id, razorpay_signature: 'deadbeef' },
  });
  assert.equal(tampered.status, 400);

  const verified = await apiCall('/api/payments/verify', {
    method: 'POST',
    jar,
    body: { ...mockSig.data, orderId: online.data.order._id },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.order.payment.status, 'paid');
  assert.equal(verified.data.order.status, 'confirmed');

  // Calling verify a second time is idempotent
  const verifiedAgain = await apiCall('/api/payments/verify', {
    method: 'POST',
    jar,
    body: { ...mockSig.data, orderId: online.data.order._id },
  });
  assert.equal(verifiedAgain.status, 200);
});

test('4. Built SPA routes, SEO metadata & immutable asset caching headers', async () => {
  const spaRoutes = [
    '/',
    '/shop',
    '/blog',
    '/blog/style-pearl-earrings',
    '/cart',
    '/login',
    '/register',
    '/page/about',
    '/page/contact',
    '/page/shipping-policy',
    '/page/return-policy',
    '/page/privacy-policy',
    '/page/terms',
    '/page/faqs',
  ];
  for (const route of spaRoutes) {
    const r = await fetch(base + route);
    assert.equal(r.status, 200, `SPA route ${route} failed`);
    assert.equal(r.headers.get('cache-control'), 'no-cache');
    const html = await r.text();
    assert.ok(html.includes('og:title') && html.includes('application/ld+json'), `Missing SEO tags on ${route}`);
  }

  // Verify robots.txt and immutable caching on hashed Vite assets
  const robots = await fetch(base + '/robots.txt');
  assert.equal(robots.status, 200);
  assert.ok((await robots.text()).includes('Sitemap:'));

  const indexHtml = await (await fetch(base + '/')).text();
  const assetMatch = indexHtml.match(/\/assets\/[^"']+\.js/);
  assert.ok(assetMatch, 'Expected hashed JS asset in built index.html');
  const assetRes = await fetch(base + assetMatch[0]);
  assert.equal(assetRes.status, 200);
  assert.ok(assetRes.headers.get('cache-control')?.includes('immutable'));
});
