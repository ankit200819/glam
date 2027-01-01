import { z } from 'zod';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { Newsletter, ContactMessage, CONTACT_STATUS, GlamStory, InstaPost, SearchConfig } from '../models/Misc.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';
import { uploadOriginalToCloudinary } from '../utils/cloudinary.js';
import { cloudinaryConfigured } from '../config/env.js';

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

const safeImgUrl = z
  .string()
  .trim()
  .min(1, 'Image URL is required')
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v) || v.startsWith('/'), 'Image must be an http(s) URL or /path');

const safeWebUrl = z
  .string()
  .trim()
  .min(1, 'Link URL is required')
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), 'Link must start with http:// or https://');

export const storySchema = z.object({
  name: z.string().trim().min(2).max(80).transform(stripTags),
  city: z.string().trim().min(2).max(60).transform(stripTags),
  quote: z.string().trim().min(4).max(260).transform(stripTags),
  photo: safeImgUrl,
  rating: z.coerce.number().int().min(1).max(5).default(5),
  isActive: z.boolean().default(true),
});

export const instaSchema = z.object({
  link: safeWebUrl,
  image: safeImgUrl,
  caption: z.string().trim().max(120).transform(stripTags).optional().default('Glamarc on Instagram'),
  isActive: z.boolean().default(true),
});

export const searchConfigSchema = z.object({
  popularSearches: z.array(z.string().trim().min(1).max(40).transform(stripTags)).max(12).default([]),
  trendingNow: z
    .array(
      z.object({
        label: z.string().trim().min(1, 'Label is required').max(40).transform(stripTags),
        image: z
          .string()
          .trim()
          .max(500)
          .refine((v) => !v || /^https?:\/\//i.test(v) || v.startsWith('/'), 'Image must be an http(s) URL or /path')
          .default(''),
        link: z
          .string()
          .trim()
          .max(300)
          .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'Link must start with / or http(s)://')
          .default('/shop'),
      })
    )
    .max(6)
    .default([]),
});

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

// ---- Glam Stories & Instagram showcase ----
export const getShowcase = asyncHandler(async (_req, res) => {
  const [stories, instaPosts] = await Promise.all([
    GlamStory.find({ isActive: true }).sort({ createdAt: -1 }).limit(30),
    InstaPost.find({ isActive: true }).sort({ createdAt: -1 }).limit(30),
  ]);
  res.json({ success: true, stories, instaPosts });
});

export const listStories = asyncHandler(async (_req, res) =>
  res.json({ success: true, stories: await GlamStory.find().sort({ createdAt: -1 }).limit(100) })
);
export const createStory = asyncHandler(async (req, res) =>
  res.status(201).json({ success: true, story: await GlamStory.create(req.body) })
);
export const updateStory = asyncHandler(async (req, res) => {
  const story = await GlamStory.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!story) throw new ApiError(404, 'Story not found');
  res.json({ success: true, story });
});
export const deleteStory = asyncHandler(async (req, res) => {
  const story = await GlamStory.findByIdAndDelete(req.params.id);
  if (!story) throw new ApiError(404, 'Story not found');
  res.json({ success: true });
});

export const listInstaPosts = asyncHandler(async (_req, res) =>
  res.json({ success: true, posts: await InstaPost.find().sort({ createdAt: -1 }).limit(100) })
);
export const createInstaPost = asyncHandler(async (req, res) =>
  res.status(201).json({ success: true, post: await InstaPost.create(req.body) })
);
export const updateInstaPost = asyncHandler(async (req, res) => {
  const post = await InstaPost.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!post) throw new ApiError(404, 'Instagram post not found');
  res.json({ success: true, post });
});
export const deleteInstaPost = asyncHandler(async (req, res) => {
  const post = await InstaPost.findByIdAndDelete(req.params.id);
  if (!post) throw new ApiError(404, 'Instagram post not found');
  res.json({ success: true });
});

// ---- Search bar configuration ----
const DEFAULT_SEARCH_CFG = {
  popularSearches: ['Pearl', 'Crystal', 'Rose gold', 'Silver', 'Gift'],
  trendingNow: [
    { label: 'Necklaces', image: '/images/cat-necklaces.webp', link: '/shop?category=Necklaces' },
    { label: 'Rings', image: '/images/cat-rings.webp', link: '/shop?category=Rings' },
    { label: 'Hampers', image: '/images/cat-gifts.webp', link: '/shop?category=Gifts' },
  ],
};

export const getSearchConfig = asyncHandler(async (_req, res) => {
  const doc = await SearchConfig.findOne({ key: 'default' }).lean();
  res.json({
    success: true,
    popularSearches: doc ? doc.popularSearches : DEFAULT_SEARCH_CFG.popularSearches,
    trendingNow: doc ? doc.trendingNow : DEFAULT_SEARCH_CFG.trendingNow,
  });
});

export const updateSearchConfig = asyncHandler(async (req, res) => {
  const doc = await SearchConfig.findOneAndUpdate(
    { key: 'default' },
    { $set: { key: 'default', popularSearches: req.body.popularSearches, trendingNow: req.body.trendingNow } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
  res.json({ success: true, popularSearches: doc.popularSearches, trendingNow: doc.trendingNow });
});
