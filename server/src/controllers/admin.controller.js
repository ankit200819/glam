import { z } from 'zod';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { Coupon, Newsletter } from '../models/Misc.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';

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

export const stats = asyncHandler(async (_req, res) => {
  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);
  const paidMatch = { status: { $ne: 'cancelled' }, $or: [{ 'payment.status': 'paid' }, { paymentMethod: 'cod' }] };

  const [revenueAgg, daily, statusAgg, users, products, orders, lowStock, recent, top] = await Promise.all([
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
  const u = await User.findByIdAndUpdate(req.params.id, { isActive: Boolean(req.body.isActive) }, { new: true });
  if (!u) throw new ApiError(404, 'User not found');
  res.json({ success: true, user: u });
});

// ---- coupons ----
export const listCoupons = asyncHandler(async (_req, res) => res.json({ success: true, coupons: await Coupon.find().sort({ createdAt: -1 }) }));
export const createCoupon = asyncHandler(async (req, res) => res.status(201).json({ success: true, coupon: await Coupon.create(req.body) }));
export const updateCoupon = asyncHandler(async (req, res) => {
  const c = await Coupon.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!c) throw new ApiError(404, 'Coupon not found');
  res.json({ success: true, coupon: c });
});
export const deleteCoupon = asyncHandler(async (req, res) => {
  await Coupon.findByIdAndDelete(req.params.id);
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

// ---- upload ----
export const uploadImages = (req, res) => {
  if (!req.files?.length) throw new ApiError(400, 'No image received');
  res.status(201).json({ success: true, urls: req.files.map((f) => `/uploads/${f.filename}`) });
};
