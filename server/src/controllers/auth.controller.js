import crypto from 'node:crypto';
import { z } from 'zod';
import User from '../models/User.js';
import Product from '../models/Product.js';
import { Cart, EmailOtp } from '../models/Misc.js';
import { env } from '../config/env.js';
import { sendOtpEmail } from '../utils/mailer.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';
import { uploadOriginalToCloudinary } from '../utils/cloudinary.js';
import { issueSession, revokeUserSession, loadUser, rotateRefreshSession } from '../middleware/security.js';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72)
  .regex(/[A-Za-z]/, 'Password needs a letter')
  .regex(/\d/, 'Password needs a number');
const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10 digit mobile number');

export const schemas = {
  register: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email().max(120),
    password,
    phone: phone.optional().or(z.literal('').transform(() => undefined)),
  }),
  login: z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(72) }),
  otpSend: z.object({
    email: z.string().trim().toLowerCase().email().max(120),
    purpose: z.enum(['login', 'register']).optional().default('login'),
  }),
  otpVerify: z.object({
    email: z.string().trim().toLowerCase().email().max(120),
    otp: z.string().trim().regex(/^\d{6}$/, 'Incorrect OTP'),
    name: z.string().trim().min(2).max(80).optional().or(z.literal('').transform(() => undefined)),
    phone: phone.optional().or(z.literal('').transform(() => undefined)),
    password: password.optional().or(z.literal('').transform(() => undefined)),
    purpose: z.enum(['login', 'register']).optional().default('login'),
  }),
  profile: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.union([phone, z.literal('')]).optional(),
    gender: z.enum(['', 'female', 'male', 'prefer_not_to_say']).optional(),
    dob: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date of birth').optional(),
  }),
  deleteAccount: z.object({ confirm: z.literal('DELETE', { message: 'Type DELETE to confirm' }) }),
  changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),
  address: z.object({
    label: z.string().trim().max(30).optional(),
    name: z.string().trim().min(2).max(80),
    phone,
    line1: z.string().trim().min(3).max(160),
    line2: z.string().trim().max(160).optional(),
    city: z.string().trim().min(2).max(60),
    state: z.string().trim().min(2).max(60),
    pincode: z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6 digit pincode'),
    isDefault: z.boolean().optional(),
  }),
};

const send = async (res, user, status = 200) => {
  await issueSession(res, user);
  res.status(status).json({ success: true, user });
};

export const register = asyncHandler(async (req, res) => {
  const exists = await User.findOne({ email: req.body.email });
  if (exists) throw new ApiError(409, 'An account with this email already exists');
  const user = await User.create({ ...req.body, role: 'user' }); // role is never taken from the client
  await send(res, user, 201);
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password +loginAttempts +lockUntil +tokenVersion');
  const bad = new ApiError(401, 'Invalid email or password');
  if (!user || !user.isActive) throw bad;
  if (user.isLocked()) throw new ApiError(429, 'Too many failed attempts. Try again in 15 minutes.');
  if (!(await user.comparePassword(req.body.password))) {
    await user.registerFailedLogin();
    throw bad;
  }
  await user.resetLoginAttempts();
  await send(res, user);
});

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const hashOtp = (email, otp) =>
  crypto.createHmac('sha256', env.JWT_SECRET).update(`otp:${email}:${otp}`).digest('hex');

const nameFromEmail = (email) => {
  const cleaned = email.split('@')[0].replace(/[._+-]+/g, ' ').trim();
  if (cleaned.length < 2) return 'Glamarc Member';
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 80);
};

export const sendOtp = asyncHandler(async (req, res) => {
  const { email, purpose } = req.body;
  const existingUser = await User.findOne({ email }).select('+lockUntil');
  if (purpose === 'register' && existingUser) {
    throw new ApiError(409, 'An account with this email already exists');
  }
  if (existingUser && !existingUser.isActive) throw new ApiError(403, 'Account is disabled');
  if (existingUser && existingUser.isLocked()) {
    throw new ApiError(429, 'Too many failed attempts. Try again in 15 minutes.');
  }

  const prev = await EmailOtp.findOne({ email });
  if (prev && !(prev.attempts > 0)) {
    const elapsed = Date.now() - prev.lastSentAt.getTime();
    if (elapsed < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
      throw new ApiError(429, `Please wait ${waitSec}s before requesting another OTP.`);
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  await EmailOtp.findOneAndUpdate(
    { email },
    { otpHash: hashOtp(email, otp), attempts: 0, lastSentAt: now, expiresAt: new Date(now.getTime() + OTP_TTL_MS) },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  let mail;
  try {
    mail = await sendOtpEmail({ to: email, otp, purpose });
  } catch (err) {
    await EmailOtp.deleteOne({ email });
    throw err;
  }

  res.json({
    success: true,
    isNewUser: !existingUser,
    devMode: Boolean(mail.devMode),
    cooldownSec: Math.ceil(OTP_COOLDOWN_MS / 1000),
    message: mail.devMode
      ? 'Dev mode: check the server terminal for your 6-digit OTP.'
      : `A 6-digit OTP has been sent to ${email}.`,
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp, name, phone: userPhone, password: userPassword, purpose } = req.body;
  if (purpose === 'register' && (!name || !userPassword)) {
    throw new ApiError(400, 'Full name and password are required');
  }

  const rec = await EmailOtp.findOne({ email });
  if (!rec || rec.expiresAt.getTime() <= Date.now()) {
    if (rec) await EmailOtp.deleteOne({ _id: rec._id });
    throw new ApiError(400, 'OTP expired or not found. Please request a new code.');
  }

  const expected = Buffer.from(rec.otpHash, 'hex');
  const actual = Buffer.from(hashOtp(email, otp), 'hex');
  const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!match) {
    const attempts = (rec.attempts || 0) + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await EmailOtp.deleteOne({ _id: rec._id });
      throw new ApiError(429, 'Incorrect OTP. Please resend a new OTP.');
    }
    rec.attempts = attempts;
    await rec.save();
    throw new ApiError(401, 'Incorrect OTP');
  }

  await EmailOtp.deleteOne({ _id: rec._id });

  let user = await User.findOne({ email }).select('+loginAttempts +lockUntil +tokenVersion');
  if (purpose === 'register') {
    if (user) throw new ApiError(409, 'An account with this email already exists');
    user = await User.create({
      name,
      email,
      emailVerified: true,
      ...(userPhone ? { phone: userPhone } : {}),
      password: userPassword,
      role: 'user',
    });
    return send(res, user, 201);
  }

  if (user) {
    if (!user.isActive) throw new ApiError(403, 'Account is disabled');
    if (user.isLocked()) throw new ApiError(429, 'Too many failed attempts. Try again in 15 minutes.');
    if (!user.emailVerified) {
      user.emailVerified = true;
      await user.save();
    }
    await user.resetLoginAttempts();
    return send(res, user);
  }

  user = await User.create({
    name: name || nameFromEmail(email),
    email,
    emailVerified: true,
    password: `${crypto.randomBytes(24).toString('base64url')}A1`,
    role: 'user',
  });
  await send(res, user, 201);
});

export const refresh = asyncHandler(async (req, res) => {
  const user = await rotateRefreshSession(req, res);
  if (!user) throw new ApiError(401, 'Session expired. Please login again.');
  res.json({ success: true, user });
});

export const logout = asyncHandler(async (req, res) => {
  const user = await loadUser(req, null).catch(() => null);
  await revokeUserSession(res, user?._id);
  res.json({ success: true });
});

export const me = (req, res) => res.json({ success: true, user: req.user });

export const updateProfile = asyncHandler(async (req, res) => {
  const { phone: nextPhone, ...rest } = req.body;
  Object.assign(req.user, rest);
  if (nextPhone === '') req.user.phone = undefined;
  else if (nextPhone !== undefined) req.user.phone = nextPhone;
  await req.user.save();
  res.json({ success: true, user: req.user });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  const file = req.files?.[0];
  if (!file) throw new ApiError(400, 'No image received');
  req.user.avatar = await uploadOriginalToCloudinary(file);
  await req.user.save();
  res.json({ success: true, user: req.user });
});

export const deleteAccount = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') {
    throw new ApiError(400, 'Admin accounts cannot be deleted here');
  }
  const userId = req.user._id;
  await Cart.deleteOne({ user: userId });
  await User.deleteOne({ _id: userId });
  await revokeUserSession(res, null);
  res.json({ success: true });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password +tokenVersion');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new ApiError(400, 'Current password is incorrect');
  user.password = req.body.newPassword;
  await user.save(); // increments tokenVersion and clears prior refreshTokenHash
  await send(res, user); // issues fresh session cookies
});

// ---- addresses ----
export const addAddress = asyncHandler(async (req, res) => {
  if (req.user.addresses.length >= 8) throw new ApiError(400, 'Maximum 8 addresses allowed');
  if (req.body.isDefault || req.user.addresses.length === 0) req.user.addresses.forEach((a) => (a.isDefault = false));
  req.user.addresses.push({ ...req.body, isDefault: req.body.isDefault || req.user.addresses.length === 0 });
  await req.user.save();
  res.status(201).json({ success: true, user: req.user });
});

export const updateAddress = asyncHandler(async (req, res) => {
  const addr = req.user.addresses.id(req.params.id);
  if (!addr) throw new ApiError(404, 'Address not found');
  if (req.body.isDefault) req.user.addresses.forEach((a) => (a.isDefault = false));
  addr.set(req.body);
  await req.user.save();
  res.json({ success: true, user: req.user });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const addr = req.user.addresses.id(req.params.id);
  if (!addr) throw new ApiError(404, 'Address not found');
  addr.deleteOne();
  await req.user.save();
  res.json({ success: true, user: req.user });
});

// ---- wishlist ----
export const getWishlist = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id).populate({ path: 'wishlist', match: { isActive: true } });
  res.json({ success: true, wishlist: u.wishlist });
});

export const toggleWishlist = asyncHandler(async (req, res) => {
  const id = String(req.params.productId);
  const has = req.user.wishlist.some((p) => String(p) === id);
  if (has) {
    req.user.wishlist.pull(id);
  } else {
    const exists = await Product.exists({ _id: id, isActive: true });
    if (!exists) throw new ApiError(404, 'Product not found');
    if (req.user.wishlist.length >= 100) throw new ApiError(400, 'Wishlist limit reached');
    req.user.wishlist.push(id);
  }
  await req.user.save();
  res.json({ success: true, added: !has, wishlist: req.user.wishlist.map(String) });
});

// ---- cart (server copy for logged-in users) ----
export const getCart = asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id }).populate({ path: 'items.product', match: { isActive: true } });
  const items = (cart?.items || []).filter((i) => i.product).map((i) => ({ product: i.product, qty: i.qty }));
  res.json({ success: true, items });
});

export const saveCart = asyncHandler(async (req, res) => {
  const items = req.body.items.map((i) => ({ product: i.productId, qty: i.qty }));
  await Cart.findOneAndUpdate({ user: req.user._id }, { items }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
  res.json({ success: true });
});

export const cartSchema = z.object({
  items: z.array(z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i), qty: z.number().int().min(1).max(10) })).max(40),
});
