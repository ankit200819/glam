import { z } from 'zod';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { Coupon, Newsletter, ContactMessage, CONTACT_STATUS } from '../models/Misc.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';
import { uploadOriginalToCloudinary } from '../utils/cloudinary.js';
import { cloudinaryConfigured } from '../config/env.js';

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/, 'Use 3-24 letters/numbers'),
  description: z.string().max(120).optional(),
  type: z.enum(['percent', 'flat']),
  value: z.coerce.number().min(1),
  maxDiscount: z.coerce.number().min(0).optional(),
  minOrder: z.coerce.number().min(0).optional(),
  usageLimit: z.coerce.number().int().min(0).optional(),
  expiresAt: z.string().datetime().optional().or(z.literal('').transform(() => undefined)),
  isActive: z.boolean().optional(),
});

export const subscribeSchema = z.object({ email: z.string().trim().toLowerCase().email().max(120) });

export const userActiveSchema = z.object({ isActive: z.boolean() });

const stripTags = (s) => String(s).replace(/[<>]/g, '').trim();

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80).transform(stripTags),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10 digit mobile number')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  orderNo: z.string().trim().max(32).transform(stripTags).optional().or(z.literal('').transform(() => undefined)),
  subject: z.string().trim().min(2, 'Subject is required').max(120).transform(stripTags),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000).transform(stripTags),
});

export const messageStatusSchema = z.object({ status: z.enum(CONTACT_STATUS) });

export const stats = asyncHandler(async (_req, res) => {
  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);
  const paidMatch = { status: { $ne: 'cancelled' }, $or: [{ 'payment.status': 'paid' }, { paymentMethod: 'cod' }] };

  const [revenueAgg, daily, statusAgg, users, products, orders, lowStock, recent, top, unreadMessages] = await Promise.all([
    Order.aggregate([{ $match: paidMatch }, { $group: { _id: null, total: { $sum: '$totalPrice' }, count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { ...paidMatch, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, revenue: { $sum: '$totalPrice' }, orders: { $sum: 1 } } },
    ]),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.countDocuments({ role: 'user' }),
    Product.countDocuments(),
    Order.countDocuments(),
    Product.find({ stock: { $lte: 5 }, isActive: true }).select('name stock images slug').sort({ stock: 1 }).limit(6),
    Order.find().sort({ createdAt: -1 }).limit(6).populate('user', 'name'),
    Product.find().sort({ sold: -1 }).limit(5).select('name sold price images'),
    ContactMessage.countDocuments({ status: 'new' }),
  ]);

  const map = new Map(daily.map((d) => [d._id, d]));
  const series = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const row = map.get(key) || map.get(d.toISOString().slice(0, 10));
    series.push({ date: key, revenue: row?.revenue || 0, orders: row?.orders || 0 });
  }

  res.json({
    success: true,
    revenue: revenueAgg[0]?.total || 0,
    paidOrders: revenueAgg[0]?.count || 0,
    orders,
    users,
    products,
    unreadMessages,
    series,
    statusBreakdown: Object.fromEntries(statusAgg.map((s) => [s._id, s.count])),
    lowStock,
    recent,
    top,
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const [users, total] = await Promise.all([
    User.find().sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30).select('-addresses -wishlist'),
    User.countDocuments(),
  ]);
  res.json({ success: true, users, total, pages: Math.ceil(total / 30) });
});

export const setUserActive = asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw new ApiError(400, 'You cannot disable yourself');
  const u = await User.findByIdAndUpdate(
    req.params.id,
    {
      isActive: req.body.isActive,
      ...(req.body.isActive ? {} : { $unset: { refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } }),
    },
    { returnDocument: 'after' }
  );
  if (!u) throw new ApiError(404, 'User not found');
  res.json({ success: true, user: u });
});

// ---- coupons ----
export const listCoupons = asyncHandler(async (_req, res) => res.json({ success: true, coupons: await Coupon.find().sort({ createdAt: -1 }) }));
export const createCoupon = asyncHandler(async (req, res) => res.status(201).json({ success: true, coupon: await Coupon.create(req.body) }));
export const updateCoupon = asyncHandler(async (req, res) => {
  const c = await Coupon.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!c) throw new ApiError(404, 'Coupon not found');
  res.json({ success: true, coupon: c });
});
export const deleteCoupon = asyncHandler(async (req, res) => {
  const c = await Coupon.findByIdAndDelete(req.params.id);
  if (!c) throw new ApiError(404, 'Coupon not found');
  res.json({ success: true });
});

// ---- newsletter ----
export const subscribe = asyncHandler(async (req, res) => {
  await Newsletter.updateOne({ email: req.body.email }, { $setOnInsert: { email: req.body.email } }, { upsert: true });
  res.status(201).json({ success: true, message: 'Welcome to the Glam Club ✨' });
});
export const listSubscribers = asyncHandler(async (_req, res) =>
  res.json({ success: true, subscribers: await Newsletter.find().sort({ createdAt: -1 }).limit(500) })
);

// ---- contact inquiries ----
export const submitContact = asyncHandler(async (req, res) => {
  const msg = await ContactMessage.create(req.body);
  res.status(201).json({
    success: true,
    message: 'Thank you for reaching out! Our care team will reply within 4–12 business hours.',
    ticketId: msg._id,
  });
});

export const listMessages = asyncHandler(async (req, res) => {
  const filter = CONTACT_STATUS.includes(req.query.status) ? { status: req.query.status } : {};
  const messages = await ContactMessage.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, messages });
});

export const updateMessageStatus = asyncHandler(async (req, res) => {
  const m = await ContactMessage.findByIdAndUpdate(req.params.id, { status: req.body.status }, { returnDocument: 'after' });
  if (!m) throw new ApiError(404, 'Message not found');
  res.json({ success: true, message: m });
});

// ---- upload (stores original full-quality image on Cloudinary when configured, else local /uploads) ----
export const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new ApiError(400, 'No image received');
  const urls = await Promise.all(req.files.map((f) => uploadOriginalToCloudinary(f)));
  res.status(201).json({
    success: true,
    storage: cloudinaryConfigured() ? 'cloudinary' : 'local',
    urls,
  });
});
