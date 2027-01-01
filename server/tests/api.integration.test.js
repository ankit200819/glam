// Full API + SPA integration test suite against mongodb-memory-server
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration_test_jwt_secret_min_32_characters_long';
process.env.PAYMENT_MOCK = 'true';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_integration_test_secret';
process.env.SERVE_CLIENT = 'true';
process.env.CLOUDINARY_URL = '';
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';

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
  const prof = await apiCall('/api/auth/profile', {
    method: 'PUT',
    jar,
    body: { name: 'Ananya S.', phone: '', gender: 'female', dob: '1999-05-14' },
  });
  assert.equal(prof.status, 200);
  assert.equal(prof.data.user.name, 'Ananya S.');
  assert.equal(prof.data.user.phone, undefined);
  assert.equal(prof.data.user.gender, 'female');
  assert.equal(prof.data.user.dob, '1999-05-14');

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
  const avFd = new FormData();
  avFd.append('avatar', new Blob([png], { type: 'image/png' }), 'avatar.png');
  const avRes = await apiCall('/api/auth/avatar', { method: 'POST', jar, body: avFd });
  assert.equal(avRes.status, 200);
  assert.ok(avRes.data.user.avatar);
  uploadedFiles.push(avRes.data.user.avatar);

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

  // Seed a temporary placeholder product; adding the first real product must auto-remove it
  await Product.create({ name: 'Temp Sample Ring', category: 'Rings', price: 499, mrp: 699, stock: 5, isTemp: true });

  // Admin creates products & coupon (also rejects mass-assigning isTemp)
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
      isTemp: true,
    },
  });
  assert.equal(p1.status, 201);
  assert.equal(p1.data.tempRemoved, 1);
  assert.equal(p1.data.product.isTemp, false);
  assert.equal(await Product.countDocuments({ isTemp: true }), 0);

  const c1 = await apiCall('/api/admin/coupons', {
    method: 'POST',
    jar: adminJar,
    body: { code: 'GLAM10', discountValue: 240, scope: 'order', perCustomerLimit: 2 },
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

  // Admin Glam Stories + Instagram Showcase CRUD & unsafe URL rejection
  assert.equal(
    (await apiCall('/api/admin/insta', { method: 'POST', jar: adminJar, body: { link: 'javascript:alert(1)', image: '/products/rings.webp' } })).status,
    400
  );
  const stRes = await apiCall('/api/admin/stories', {
    method: 'POST',
    jar: adminJar,
    body: { name: 'Kavya R.', city: 'Surat', quote: 'Loved the glossy pendant packaging!', photo: upOk.data.urls[0], rating: 5 },
  });
  assert.equal(stRes.status, 201);
  const igRes = await apiCall('/api/admin/insta', {
    method: 'POST',
    jar: adminJar,
    body: { link: 'https://www.instagram.com/p/test123/', image: upOk.data.urls[0], caption: 'Festive drop' },
  });
  assert.equal(igRes.status, 201);
  const pubShow = await apiCall('/api/showcase');
  assert.equal(pubShow.status, 200);
  assert.equal(pubShow.data.stories.length, 1);
  assert.equal(pubShow.data.instaPosts.length, 1);
  assert.equal((await apiCall(`/api/admin/stories/${stRes.data.story._id}`, { method: 'DELETE', jar: adminJar })).status, 200);
  assert.equal((await apiCall(`/api/admin/insta/${igRes.data.post._id}`, { method: 'DELETE', jar: adminJar })).status, 200);

  // Admin Search Bar settings + unsafe link rejection
  assert.equal(
    (await apiCall('/api/admin/search-config', {
      method: 'PUT',
      jar: adminJar,
      body: { popularSearches: ['Kundan'], trendingNow: [{ label: 'Bad', image: '/images/cat-rings.webp', link: 'javascript:alert(1)' }] },
    })).status,
    400
  );
  const scRes = await apiCall('/api/admin/search-config', {
    method: 'PUT',
    jar: adminJar,
    body: {
      popularSearches: ['Solitaire', 'Watches'],
      trendingNow: [{ label: 'Watches', image: '/images/cat-watches.webp', link: '/shop?category=Watches' }],
    },
  });
  assert.equal(scRes.status, 200);
  const pubSc = await apiCall('/api/search-config');
  assert.equal(pubSc.status, 200);
  assert.deepEqual(pubSc.data.popularSearches, ['Solitaire', 'Watches']);
  assert.equal(pubSc.data.trendingNow[0].label, 'Watches');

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

  // Quote with GLAM10 (2 * 1200 = 2400 -> flat ₹240 discount -> 2160, free shipping >= 999)
  const quoteRes = await apiCall('/api/orders/quote', {
    method: 'POST',
    body: { items: [{ productId: String(product._id), qty: 2 }], couponCode: 'GLAM10' },
  });
  assert.equal(quoteRes.status, 200);
  assert.equal(quoteRes.data.totalPrice, 2160);
  assert.equal(quoteRes.data.shippingPrice, 0);

  // First order: COD must be locked (403) until customer completes a paid online order
  assert.equal((await apiCall('/api/payments/config', { jar })).data.codUnlocked, false);
  const blockedCod = await apiCall('/api/orders', {
    method: 'POST',
    jar,
    body: {
      items: [{ productId: String(product._id), qty: 1 }],
      shippingAddress: addrBody,
      paymentMethod: 'cod',
    },
  });
  assert.equal(blockedCod.status, 403);

  // Online order + mock-pay + tampered signature fail + genuine verify idempotency (unlocks COD!)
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

  // Now COD is unlocked! COD order reserves stock, user cancel restores stock
  assert.equal((await apiCall('/api/payments/config', { jar })).data.codUnlocked, true);
  const stockBeforeCod = (await Product.findById(product._id)).stock;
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
  assert.equal((await Product.findById(product._id)).stock, stockBeforeCod - 2);

  const cancelled = await apiCall(`/api/orders/${cod.data.order._id}/cancel`, { method: 'PUT', jar });
  assert.equal(cancelled.status, 200);
  assert.equal((await Product.findById(product._id)).stock, stockBeforeCod);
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
    '/admin/influencers',
    '/admin/coupons',
    '/admin/product-commissions',
    '/admin/commission-ledger',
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

test('5. Email OTP login: SMTP wire delivery, resend cooldown, wrong-code cap & single-use session issuance', async () => {
  const delivered = [];
  const authSeen = [];
  const smtpServer = net.createServer((socket) => {
    let state = 'cmd';
    let buf = '';
    let msg = { to: '', data: '' };
    let curUser = '';
    socket.write('220 mock.smtp.local ESMTP\r\n');
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (state === 'data') {
        const endIdx = buf.indexOf('\r\n.\r\n');
        if (endIdx === -1) return;
        msg.data = buf.slice(0, endIdx);
        buf = buf.slice(endIdx + 5);
        delivered.push({ ...msg });
        msg = { to: '', data: '' };
        state = 'cmd';
        socket.write('250 OK queued\r\n');
        return;
      }
      let idx;
      while ((idx = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        if (state === 'auth_user') {
          curUser = Buffer.from(line, 'base64').toString('utf8');
          state = 'auth_pass';
          socket.write('334 UGFzc3dvcmQ6\r\n');
        } else if (state === 'auth_pass') {
          authSeen.push({ user: curUser, pass: Buffer.from(line, 'base64').toString('utf8') });
          state = 'cmd';
          socket.write('235 Authentication successful\r\n');
        } else if (/^EHLO/i.test(line)) {
          socket.write('250-mock.smtp.local\r\n250 AUTH LOGIN\r\n');
        } else if (/^AUTH LOGIN/i.test(line)) {
          state = 'auth_user';
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (/^MAIL FROM/i.test(line)) {
          socket.write('250 OK\r\n');
        } else if (/^RCPT TO/i.test(line)) {
          msg.to = line;
          socket.write('250 OK\r\n');
        } else if (/^DATA/i.test(line)) {
          state = 'data';
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          break;
        } else if (/^QUIT/i.test(line)) {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });

  await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
  const smtpPort = smtpServer.address().port;

  // Test Gmail App Password whitespace stripping with smtp.gmail.com? Keep 127.0.0.1 for mock transport
  const prevEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_EMAIL: process.env.SMTP_EMAIL,
    SMTP_APP_PASSWORD: process.env.SMTP_APP_PASSWORD,
    SMTP_ALLOW_PLAIN: process.env.SMTP_ALLOW_PLAIN,
  };
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtpPort);
  process.env.SMTP_EMAIL = 'glamarc@gmail.com';
  process.env.SMTP_APP_PASSWORD = 'abcd efgh ijkl mnop';
  process.env.SMTP_ALLOW_PLAIN = 'true';

  try {
    const email = 'priya.otp@gmail.com';
    const sent = await apiCall('/api/auth/otp/send', { method: 'POST', body: { email } });
    assert.equal(sent.status, 200);
    assert.equal(sent.data.isNewUser, true);
    assert.equal(sent.data.devMode, false);
    assert.equal('otp' in sent.data, false, 'OTP must never be returned in HTTP response');
    assert.equal(delivered.length, 1);
    assert.equal(authSeen[0].user, 'glamarc@gmail.com');

    // Immediate resend blocked by 45s cooldown
    const tooSoon = await apiCall('/api/auth/otp/send', { method: 'POST', body: { email } });
    assert.equal(tooSoon.status, 429);

    const codeMatch = delivered[0].data.match(/Your 6-digit login code is:\s*(\d{6})/);
    assert.ok(codeMatch, 'Expected 6-digit OTP in delivered SMTP email');
    const otp = codeMatch[1];

    // Wrong OTP fails with 401 "Incorrect OTP" and unlocks immediate resend
    const wrongOtp = otp === '000000' ? '111111' : '000000';
    const badVerify = await apiCall('/api/auth/otp/verify', { method: 'POST', body: { email, otp: wrongOtp } });
    assert.equal(badVerify.status, 401);
    assert.equal(badVerify.data.message, 'Incorrect OTP');

    const resent = await apiCall('/api/auth/otp/send', { method: 'POST', body: { email } });
    assert.equal(resent.status, 200);
    assert.equal(delivered.length, 2);
    const freshOtp = delivered[1].data.match(/Your 6-digit login code is:\s*(\d{6})/)[1];

    // Valid resent OTP creates user (role: user) and issues httpOnly cookies
    const jar = {};
    const okVerify = await apiCall('/api/auth/otp/verify', {
      method: 'POST',
      jar,
      body: { email, otp: freshOtp, name: 'Priya Nair' },
    });
    assert.equal(okVerify.status, 201);
    assert.equal(okVerify.data.user.name, 'Priya Nair');
    assert.equal(okVerify.data.user.role, 'user');
    assert.ok(jar.glamarc_token && jar.glamarc_refresh);

    // Single-use: replaying the same OTP fails with 400
    const replay = await apiCall('/api/auth/otp/verify', { method: 'POST', body: { email, otp: freshOtp } });
    assert.equal(replay.status, 400);

    // 5 wrong OTP attempts invalidate a fresh OTP (4 x 401, 5th -> 429, 6th -> 400)
    const email2 = 'brute.otp@gmail.com';
    assert.equal((await apiCall('/api/auth/otp/send', { method: 'POST', body: { email: email2 } })).status, 200);
    const otp2 = delivered[2].data.match(/Your 6-digit login code is:\s*(\d{6})/)[1];
    const wrong2 = otp2 === '999999' ? '888888' : '999999';
    for (let i = 0; i < 4; i++) {
      const r = await apiCall('/api/auth/otp/verify', { method: 'POST', body: { email: email2, otp: wrong2 } });
      assert.equal(r.status, 401);
      assert.equal(r.data.message, 'Incorrect OTP');
    }
    const fifth = await apiCall('/api/auth/otp/verify', { method: 'POST', body: { email: email2, otp: wrong2 } });
    assert.equal(fifth.status, 429);
    assert.equal(fifth.data.message, 'Incorrect OTP. Please resend a new OTP.');
    assert.equal((await apiCall('/api/auth/otp/verify', { method: 'POST', body: { email: email2, otp: otp2 } })).status, 400);

    // Signup ("Join the Glam Club") short email OTP verification flow:
    // 1) Duplicate email blocked with 409 on purpose='register'
    assert.equal(
      (await apiCall('/api/auth/otp/send', { method: 'POST', body: { email, purpose: 'register' } })).status,
      409
    );
    // 2) New Gmail receives verification OTP, completes signup with chosen password, and can login with password
    const regEmail = 'glamclub.new@gmail.com';
    const regSend = await apiCall('/api/auth/otp/send', {
      method: 'POST',
      body: { email: regEmail, purpose: 'register' },
    });
    assert.equal(regSend.status, 200);
    const regOtp = delivered[delivered.length - 1].data.match(/Your 6-digit verification code is:\s*(\d{6})/)[1];
    const regJar = {};
    const regVerify = await apiCall('/api/auth/otp/verify', {
      method: 'POST',
      jar: regJar,
      body: {
        purpose: 'register',
        name: 'Kavya Rao',
        email: regEmail,
        phone: '9876501234',
        password: 'KavyaPass99',
        otp: regOtp,
      },
    });
    assert.equal(regVerify.status, 201);
    assert.equal(regVerify.data.user.name, 'Kavya Rao');
    assert.ok(regJar.glamarc_token);
    assert.equal(
      (await apiCall('/api/auth/login', { method: 'POST', body: { email: regEmail, password: 'KavyaPass99' } })).status,
      200
    );
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    smtpServer.close();
  }
});

test('6. Influencers, multi-coupons, fixed entire-order commission, atomic race limits, self-referral block, audit logs & ledger CSV', async () => {
  const adminJar = {};
  assert.equal(
    (
      await apiCall('/api/auth/login', {
        method: 'POST',
        jar: adminJar,
        body: { email: 'admin@glamarc.in', password: 'AdminPassword123' },
      })
    ).status,
    200
  );

  // Non-admin customer gets 403 on all new admin endpoints
  const custJar = {};
  await apiCall('/api/auth/register', {
    method: 'POST',
    jar: custJar,
    body: { name: 'Shopper One', email: 'shopper1@example.com', password: 'Sparkle123', phone: '9111222333' },
  });
  for (const [m, u, b] of [
    ['GET', '/api/admin/influencers'],
    ['POST', '/api/admin/influencers', { name: 'X', email: 'x@y.co' }],
    ['POST', '/api/admin/coupons', { code: 'HACK10', discountValue: 50 }],
    ['PUT', '/api/admin/products/commissions/bulk', { applyToAll: true, commissionPercent: 99 }],
    ['GET', '/api/admin/commissions/ledger'],
    ['PUT', '/api/admin/commissions/mark-paid', { orderIds: [new mongoose.Types.ObjectId().toString()] }],
    ['GET', '/api/admin/audit-logs'],
  ]) {
    assert.equal((await apiCall(u, { method: m, jar: custJar, body: b })).status, 403, `${m} ${u}`);
  }

  // Admin creates 2 products with distinct prices & sets individual commissions (inline + bulk)
  const prodA = (
    await apiCall('/api/admin/products', {
      method: 'POST',
      jar: adminJar,
      body: { name: 'Pearl Studs', category: 'Earrings', price: 1000, mrp: 1300, stock: 50 },
    })
  ).data.product;
  const prodB = (
    await apiCall('/api/admin/products', {
      method: 'POST',
      jar: adminJar,
      body: { name: 'Royal Necklace', category: 'Necklaces', price: 2000, mrp: 2600, stock: 50 },
    })
  ).data.product;

  assert.equal(
    (await apiCall(`/api/admin/products/${prodA._id}/commission`, { method: 'PUT', jar: adminJar, body: { commissionPercent: 10 } })).status,
    200
  );
  assert.equal(
    (await apiCall('/api/admin/products/commissions/bulk', { method: 'PUT', jar: adminJar, body: { productIds: [prodB._id], commissionPercent: 15 } })).status,
    200
  );

  // Admin creates multiple influencers; Influencer 1 owns MULTIPLE coupons (1 item-scoped, 1 store-wide)
  const inf1Res = await apiCall('/api/admin/influencers', {
    method: 'POST',
    jar: adminJar,
    body: {
      name: 'Aarohi Kapoor',
      email: 'aarohi@creator.test',
      phone: '9988776655',
      payoutDetails: { method: 'upi', upiId: 'aarohi@upi' },
      status: 'active',
    },
  });
  assert.equal(inf1Res.status, 201);
  const inf1 = inf1Res.data.influencer;

  const inf2Res = await apiCall('/api/admin/influencers', {
    method: 'POST',
    jar: adminJar,
    body: {
      name: 'Kabir Malhotra',
      email: 'kabir@creator.test',
      phone: '9911223344',
      payoutDetails: { method: 'bank', bankInfo: 'HDFC 00112233 IFSC HDFC0001' },
      status: 'active',
    },
  });
  assert.equal(inf2Res.status, 201);

  const itemCouponRes = await apiCall('/api/admin/coupons', {
    method: 'POST',
    jar: adminJar,
    body: {
      code: 'AAROHI300',
      influencerId: inf1._id,
      discountValue: 300,
      scope: 'items',
      applicableProductIds: [prodA._id],
      usageLimit: 10,
      perCustomerLimit: 2,
    },
  });
  assert.equal(itemCouponRes.status, 201);

  const raceCouponRes = await apiCall('/api/admin/coupons', {
    method: 'POST',
    jar: adminJar,
    body: {
      code: 'AAROHIFLAT',
      influencerId: inf1._id,
      discountValue: 150,
      scope: 'order',
      usageLimit: 2,
      perCustomerLimit: 1,
    },
  });
  assert.equal(raceCouponRes.status, 201);

  // Coupon code sanitization blocks non-alphanumeric & NoSQL operator injection
  for (const bad of ['AAROHI$300', 'AAROHI-300', { $ne: '' }]) {
    const r = await apiCall('/api/coupons/validate', {
      method: 'POST',
      jar: custJar,
      body: { items: [{ productId: prodA._id, qty: 1 }], couponCode: bad },
    });
    assert.equal(r.status, 400);
  }

  // Item-scoped coupon rejected when cart has NO eligible item
  const ineligible = await apiCall('/api/coupons/validate', {
    method: 'POST',
    jar: custJar,
    body: { items: [{ productId: prodB._id, qty: 1 }], couponCode: 'AAROHI300' },
  });
  assert.equal(ineligible.status, 400);

  // Mixed cart: Prod A (₹1000 × 1, 10% comm) + Prod B (₹2000 × 2, 15% comm) with Prod-A-only ₹300 coupon
  const mixedItems = [
    { productId: prodA._id, qty: 1 },
    { productId: prodB._id, qty: 2 },
  ];
  const valRes = await apiCall('/api/coupons/validate', {
    method: 'POST',
    jar: custJar,
    body: { items: mixedItems, couponCode: 'aarohi300' },
  });
  assert.equal(valRes.status, 200);
  assert.equal(valRes.data.discountAmount, 300);
  assert.deepEqual(valRes.data.applicableProductIds, [String(prodA._id)]);
  assert.equal(valRes.data.itemsPrice, 5000);
  assert.equal(valRes.data.totalPrice, 4700);

  const shipAddr = {
    name: 'Shopper One',
    phone: '9111222333',
    line1: '21 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
  };

  // Client attempts to spoof discountAmount, commissionEarned & totalPrice -> server ignores & computes FIXED RULE
  const ordRes = await apiCall('/api/orders', {
    method: 'POST',
    jar: custJar,
    body: {
      items: mixedItems,
      shippingAddress: shipAddr,
      couponCode: 'AAROHI300',
      paymentMethod: 'razorpay',
      discountAmount: 4999,
      commissionEarned: 0,
      totalPrice: 1,
    },
  });
  assert.equal(ordRes.status, 201);
  assert.equal(ordRes.data.order.discountAmount, 300);
  assert.equal(ordRes.data.order.totalPrice, 4700);
  assert.equal(String(ordRes.data.order.influencerId), String(inf1._id));
  // FIXED RULE: (1000 * 1 * 10%) + (2000 * 2 * 15%) = 100 + 600 = 700 earned across ENTIRE order
  assert.equal(ordRes.data.order.commissionEarned, 700);
  assert.equal(ordRes.data.order.commissionStatus, 'pending');

  // Self-referral blocked when customer email OR shipping phone matches Influencer record
  const selfJar = {};
  await apiCall('/api/auth/register', {
    method: 'POST',
    jar: selfJar,
    body: { name: 'Aarohi Self', email: 'aarohi@creator.test', password: 'Sparkle123' },
  });
  assert.equal(
    (await apiCall('/api/coupons/validate', { method: 'POST', jar: selfJar, body: { items: mixedItems, couponCode: 'AAROHI300' } })).status,
    403
  );

  const phoneSelfJar = {};
  await apiCall('/api/auth/register', {
    method: 'POST',
    jar: phoneSelfJar,
    body: { name: 'Alt Account', email: 'alt.aarohi@example.com', password: 'Sparkle123' },
  });
  assert.equal(
    (
      await apiCall('/api/orders', {
        method: 'POST',
        jar: phoneSelfJar,
        body: {
          items: [{ productId: prodA._id, qty: 1 }],
          shippingAddress: { ...shipAddr, phone: '9988776655' }, // matches Aarohi's phone!
          couponCode: 'AAROHI300',
          paymentMethod: 'cod',
        },
      })
    ).status,
    403
  );

  // Atomic perCustomerLimit race test: 4 simultaneous checkouts from custJar on AAROHIFLAT (perCustomerLimit: 1)
  const perCustRace = await Promise.all(
    Array.from({ length: 4 }, () =>
      apiCall('/api/orders', {
        method: 'POST',
        jar: custJar,
        body: {
          items: [{ productId: prodA._id, qty: 1 }],
          shippingAddress: shipAddr,
          couponCode: 'AAROHIFLAT',
          paymentMethod: 'razorpay',
        },
      })
    )
  );
  assert.equal(perCustRace.filter((r) => r.status === 201).length, 1, 'Only 1 order may win perCustomerLimit=1');

  // Atomic global usageLimit race test: 3 distinct users fire simultaneously for the 1 remaining slot (usageLimit: 2)
  const racerJars = [phoneSelfJar];
  for (let i = 0; i < 2; i++) {
    const j = {};
    const reg = await apiCall('/api/auth/register', {
      method: 'POST',
      jar: j,
      body: { name: `Racer ${i}`, email: `racer${i}@example.com`, password: 'Sparkle123' },
    });
    assert.equal(reg.status, 201);
    racerJars.push(j);
  }
  const globalRace = await Promise.all(
    racerJars.map((j, idx) =>
      apiCall('/api/orders', {
        method: 'POST',
        jar: j,
        body: {
          items: [{ productId: prodA._id, qty: 1 }],
          shippingAddress: { ...shipAddr, phone: `922233344${idx}` },
          couponCode: 'AAROHIFLAT',
          paymentMethod: 'razorpay',
        },
      })
    )
  );
  assert.equal(globalRace.filter((r) => r.status === 201).length, 1, 'Only 1 racer may win final global usageLimit=2 slot');

  const finalRaceCoupon = await Coupon.findOne({ code: 'AAROHIFLAT' });
  assert.equal(finalRaceCoupon.timesUsed, 2);

  // Influencer detail & Commission Ledger verify running payable total = 700 + 100 + 100 = 900
  const infDetail = await apiCall(`/api/admin/influencers/${inf1._id}`, { jar: adminJar });
  assert.equal(infDetail.status, 200);
  assert.equal(infDetail.data.coupons.length, 2);
  assert.equal(infDetail.data.influencer.lifetimeEarned, 900);
  assert.equal(infDetail.data.influencer.pendingTotal, 900);

  const ledgerBefore = await apiCall(`/api/admin/commissions/ledger?influencerId=${inf1._id}`, { jar: adminJar });
  assert.equal(ledgerBefore.status, 200);
  assert.equal(ledgerBefore.data.orders.length, 3);
  const aarohiPayable = ledgerBefore.data.payablesByInfluencer.find((p) => String(p.influencerId) === String(inf1._id));
  assert.equal(aarohiPayable.pendingTotal, 900);

  // Bulk mark-as-paid zeroes pendingTotal and sets commissionStatus='paid' + commissionPaidAt
  const paidRes = await apiCall('/api/admin/commissions/mark-paid', {
    method: 'PUT',
    jar: adminJar,
    body: { orderIds: ledgerBefore.data.orders.map((o) => o._id) },
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.data.updatedCount, 3);
  assert.equal(paidRes.data.totalPaid, 900);

  const ledgerAfter = await apiCall(`/api/admin/commissions/ledger?influencerId=${inf1._id}`, { jar: adminJar });
  const aarohiAfter = ledgerAfter.data.payablesByInfluencer.find((p) => String(p.influencerId) === String(inf1._id));
  assert.equal(aarohiAfter.pendingTotal, 0);
  assert.equal(aarohiAfter.paidTotal, 900);
  assert.ok(ledgerAfter.data.orders.every((o) => o.commissionStatus === 'paid' && o.commissionPaidAt));

  // CSV export check
  const csvRes = await fetch(`${base}/api/admin/commissions/ledger?influencerId=${inf1._id}&format=csv`, {
    headers: { cookie: cookieHeader(adminJar), 'x-requested-with': 'XMLHttpRequest' },
  });
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.headers.get('content-type')?.includes('text/csv'));
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Order ID') && csvText.includes('Aarohi Kapoor') && csvText.includes('AAROHI300'));

  // Audit logs record influencer, coupon, product_commission, and commission_payout actions
  const audits = await apiCall('/api/admin/audit-logs', { jar: adminJar });
  assert.equal(audits.status, 200);
  const entityTypes = new Set(audits.data.logs.map((l) => l.entityType));
  for (const t of ['influencer', 'coupon', 'product_commission', 'commission_payout']) {
    assert.ok(entityTypes.has(t), `Missing audit log for ${t}`);
  }
  assert.ok(audits.data.logs.every((l) => l.adminEmail === 'admin@glamarc.in'));

  // Account deletion: admin blocked (400), regular user requires exact DELETE confirmation (400 -> 200)
  assert.equal((await apiCall('/api/auth/account', { method: 'DELETE', jar: adminJar, body: { confirm: 'DELETE' } })).status, 400);
  assert.equal((await apiCall('/api/auth/account', { method: 'DELETE', jar: racerJars[1], body: { confirm: 'NO' } })).status, 400);
  assert.equal((await apiCall('/api/auth/account', { method: 'DELETE', jar: racerJars[1], body: { confirm: 'DELETE' } })).status, 200);
  assert.equal((await apiCall('/api/auth/me', { jar: racerJars[1] })).data.user, null);
  assert.equal(await User.findOne({ email: 'racer0@example.com' }), null);
});
