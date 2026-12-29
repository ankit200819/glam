import mongoose from 'mongoose';
import { z } from 'zod';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { AuditLog, Coupon, Influencer } from '../models/Misc.js';
import { ApiError, asyncHandler, round2 } from '../utils/helpers.js';
import { recordAudit } from '../utils/audit.js';
import { COUPON_CODE_RX } from '../utils/pricing.js';

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const stripTags = (s) => String(s).replace(/[<>]/g, '').trim();

const nullableInt = z.preprocess(
  (v) => (v === '' || v === undefined || v === null || v === 0 || v === '0' ? null : Number(v)),
  z.number().int().min(1).nullable()
);

const nullableDate = z.preprocess((v) => {
  if (v === '' || v === undefined || v === null) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d;
}, z.date().nullable());

export const schemas = {
  influencer: z.object({
    name: z.string().trim().min(2).max(80).transform(stripTags),
    email: z.string().trim().toLowerCase().email().max(120),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10 digit mobile number')
      .optional()
      .or(z.literal('')),
    payoutDetails: z
      .object({
        method: z.enum(['upi', 'bank']).default('upi'),
        upiId: z.string().trim().max(120).transform(stripTags).optional().default(''),
        bankInfo: z.string().trim().max(300).transform(stripTags).optional().default(''),
      })
      .optional()
      .default({ method: 'upi', upiId: '', bankInfo: '' }),
    status: z.enum(['active', 'inactive']).optional().default('active'),
  }),

  couponCreate: z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(COUPON_CODE_RX, 'Coupon code must be 2–24 uppercase letters and numbers only'),
    influencerId: z
      .union([oid, z.null(), z.literal('')])
      .optional()
      .transform((v) => (v ? v : null)),
    description: z.string().trim().max(120).transform(stripTags).optional().default(''),
    discountType: z.literal('flat').optional().default('flat'),
    discountValue: z.coerce.number().min(1, 'Flat discount must be at least ₹1'),
    scope: z.enum(['order', 'items']).optional().default('order'),
    applicableProductIds: z.array(oid).max(200).optional().default([]),
    usageLimit: nullableInt.optional().default(null),
    perCustomerLimit: z.coerce.number().int().min(1).optional().default(1),
    expiryDate: nullableDate.optional().default(null),
    isActive: z.boolean().optional().default(true),
  }),

  couponUpdate: z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(COUPON_CODE_RX, 'Coupon code must be 2–24 uppercase letters and numbers only')
      .optional(),
    influencerId: z
      .union([oid, z.null(), z.literal('')])
      .optional()
      .transform((v) => (v === undefined ? undefined : v || null)),
    description: z.string().trim().max(120).transform(stripTags).optional(),
    discountType: z.literal('flat').optional(),
    discountValue: z.coerce.number().min(1).optional(),
    scope: z.enum(['order', 'items']).optional(),
    applicableProductIds: z.array(oid).max(200).optional(),
    usageLimit: nullableInt.optional(),
    perCustomerLimit: z.coerce.number().int().min(1).optional(),
    expiryDate: nullableDate.optional(),
    isActive: z.boolean().optional(),
  }),

  markPaid: z.object({
    orderIds: z.array(oid).min(1).max(500).optional(),
    influencerId: oid.optional(),
  }),
};

// ---------------- INFLUENCERS ----------------
async function aggregateInfluencerTotals(influencerIds = null) {
  const match = {
    influencerId: influencerIds ? { $in: influencerIds } : { $ne: null },
    status: { $ne: 'cancelled' },
  };
  const [orderAgg, couponAgg] = await Promise.all([
    Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$influencerId',
          lifetimeEarned: { $sum: '$commissionEarned' },
          paidTotal: {
            $sum: { $cond: [{ $eq: ['$commissionStatus', 'paid'] }, '$commissionEarned', 0] },
          },
          pendingTotal: {
            $sum: { $cond: [{ $eq: ['$commissionStatus', 'pending'] }, '$commissionEarned', 0] },
          },
          ordersCount: { $sum: 1 },
        },
      },
    ]),
    Coupon.aggregate([
      { $match: { influencerId: influencerIds ? { $in: influencerIds } : { $ne: null } } },
      { $group: { _id: '$influencerId', couponsCount: { $sum: 1 } } },
    ]),
  ]);

  const orderMap = new Map(orderAgg.map((r) => [String(r._id), r]));
  const couponMap = new Map(couponAgg.map((r) => [String(r._id), r.couponsCount]));
  return { orderMap, couponMap };
}

export const listInfluencers = asyncHandler(async (_req, res) => {
  const docs = await Influencer.find().sort({ createdAt: -1 });
  const { orderMap, couponMap } = await aggregateInfluencerTotals();

  const influencers = docs.map((d) => {
    const o = orderMap.get(String(d._id));
    return {
      ...d.toObject(),
      couponsCount: couponMap.get(String(d._id)) || 0,
      ordersCount: o?.ordersCount || 0,
      lifetimeEarned: round2(o?.lifetimeEarned || 0),
      paidTotal: round2(o?.paidTotal || 0),
      pendingTotal: round2(o?.pendingTotal || 0),
    };
  });

  res.json({ success: true, influencers });
});

export const getInfluencer = asyncHandler(async (req, res) => {
  const inf = await Influencer.findById(req.params.id);
  if (!inf) throw new ApiError(404, 'Influencer not found');

  const [{ orderMap, couponMap }, coupons, recentOrders] = await Promise.all([
    aggregateInfluencerTotals([inf._id]),
    Coupon.find({ influencerId: inf._id })
      .sort({ createdAt: -1 })
      .populate('applicableProductIds', 'name price category'),
    Order.find({ influencerId: inf._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('user', 'name email'),
  ]);

  const o = orderMap.get(String(inf._id));
  res.json({
    success: true,
    influencer: {
      ...inf.toObject(),
      couponsCount: couponMap.get(String(inf._id)) || 0,
      ordersCount: o?.ordersCount || 0,
      lifetimeEarned: round2(o?.lifetimeEarned || 0),
      paidTotal: round2(o?.paidTotal || 0),
      pendingTotal: round2(o?.pendingTotal || 0),
    },
    coupons,
    orders: recentOrders,
  });
});

export const createInfluencer = asyncHandler(async (req, res) => {
  const exists = await Influencer.findOne({ email: req.body.email });
  if (exists) throw new ApiError(409, 'An influencer with this email already exists');

  const influencer = await Influencer.create(req.body);
  await recordAudit(req, {
    entityType: 'influencer',
    entityId: influencer._id,
    action: 'create',
    changes: { after: influencer.toObject() },
  });
  res.status(201).json({ success: true, influencer });
});

export const updateInfluencer = asyncHandler(async (req, res) => {
  const influencer = await Influencer.findById(req.params.id);
  if (!influencer) throw new ApiError(404, 'Influencer not found');

  if (req.body.email && req.body.email !== influencer.email) {
    const dup = await Influencer.findOne({ email: req.body.email, _id: { $ne: influencer._id } });
    if (dup) throw new ApiError(409, 'Another influencer already uses this email');
  }

  const before = influencer.toObject();
  if (req.body.name !== undefined) influencer.name = req.body.name;
  if (req.body.email !== undefined) influencer.email = req.body.email;
  if (req.body.phone !== undefined) influencer.phone = req.body.phone;
  if (req.body.status !== undefined) influencer.status = req.body.status;
  if (req.body.payoutDetails !== undefined) {
    influencer.payoutDetails = {
      method: req.body.payoutDetails.method ?? influencer.payoutDetails?.method ?? 'upi',
      upiId: req.body.payoutDetails.upiId ?? influencer.payoutDetails?.upiId ?? '',
      bankInfo: req.body.payoutDetails.bankInfo ?? influencer.payoutDetails?.bankInfo ?? '',
    };
  }
  await influencer.save();

  const action =
    req.body.status && req.body.status !== before.status
      ? req.body.status === 'inactive'
        ? 'deactivate'
        : 'activate'
      : 'update';

  await recordAudit(req, {
    entityType: 'influencer',
    entityId: influencer._id,
    action,
    changes: { before, after: influencer.toObject() },
  });

  res.json({ success: true, influencer });
});

// ---------------- COUPONS ----------------
async function validateCouponPayload(payload, current = null) {
  const scope = payload.scope ?? current?.scope ?? 'order';
  const influencerId =
    payload.influencerId !== undefined ? payload.influencerId : current?.influencerId ?? null;

  if (influencerId) {
    const exists = await Influencer.exists({ _id: influencerId });
    if (!exists) throw new ApiError(400, 'Selected influencer does not exist');
  }

  let applicableProductIds =
    payload.applicableProductIds ??
    (current?.applicableProductIds ? current.applicableProductIds.map(String) : []);

  if (scope === 'items') {
    applicableProductIds = [...new Set(applicableProductIds.map(String))];
    if (!applicableProductIds.length) {
      throw new ApiError(400, 'Select at least one product when coupon scope is Specific Products');
    }
    const count = await Product.countDocuments({ _id: { $in: applicableProductIds } });
    if (count !== applicableProductIds.length) {
      throw new ApiError(400, 'One or more selected products do not exist');
    }
  } else {
    applicableProductIds = [];
  }

  return { scope, influencerId, applicableProductIds };
}

export const listCoupons = asyncHandler(async (req, res) => {
  const filter = {};
  const { influencerId, state } = req.query;
  if (influencerId === 'none') filter.influencerId = null;
  else if (influencerId && /^[a-f\d]{24}$/i.test(String(influencerId))) {
    filter.influencerId = influencerId;
  }

  const now = new Date();
  if (state === 'active') {
    filter.isActive = true;
    filter.$or = [{ expiryDate: null }, { expiryDate: { $gt: now } }];
  } else if (state === 'inactive') {
    filter.isActive = false;
  } else if (state === 'expired') {
    filter.expiryDate = { $ne: null, $lte: now };
  }

  const coupons = await Coupon.find(filter)
    .sort({ createdAt: -1 })
    .populate('influencerId', 'name email status')
    .populate('applicableProductIds', 'name price category');

  res.json({ success: true, coupons });
});

export const createCoupon = asyncHandler(async (req, res) => {
  const dup = await Coupon.findOne({ code: req.body.code });
  if (dup) throw new ApiError(409, `Coupon code "${req.body.code}" already exists`);

  const normalized = await validateCouponPayload(req.body);
  const coupon = await Coupon.create({
    ...req.body,
    discountType: 'flat',
    ...normalized,
  });

  await recordAudit(req, {
    entityType: 'coupon',
    entityId: coupon._id,
    action: 'create',
    changes: { after: coupon.toObject() },
  });

  const populated = await Coupon.findById(coupon._id)
    .populate('influencerId', 'name email status')
    .populate('applicableProductIds', 'name price category');

  res.status(201).json({ success: true, coupon: populated });
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw new ApiError(404, 'Coupon not found');

  if (req.body.code && req.body.code !== coupon.code) {
    const dup = await Coupon.findOne({ code: req.body.code, _id: { $ne: coupon._id } });
    if (dup) throw new ApiError(409, `Coupon code "${req.body.code}" already exists`);
  }

  const before = coupon.toObject();
  const normalized = await validateCouponPayload(req.body, coupon);

  Object.assign(coupon, req.body, { discountType: 'flat', ...normalized });
  await coupon.save();

  const action =
    req.body.isActive !== undefined && req.body.isActive !== before.isActive
      ? req.body.isActive
        ? 'activate'
        : 'deactivate'
      : 'update';

  await recordAudit(req, {
    entityType: 'coupon',
    entityId: coupon._id,
    action,
    changes: { before, after: coupon.toObject() },
  });

  const populated = await Coupon.findById(coupon._id)
    .populate('influencerId', 'name email status')
    .populate('applicableProductIds', 'name price category');

  res.json({ success: true, coupon: populated });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) throw new ApiError(404, 'Coupon not found');

  await recordAudit(req, {
    entityType: 'coupon',
    entityId: coupon._id,
    action: 'delete',
    changes: { before: coupon.toObject() },
  });

  res.json({ success: true });
});

// ---------------- COMMISSION LEDGER & PAYOUTS ----------------
const csvCell = (val) => {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

export const commissionLedger = asyncHandler(async (req, res) => {
  const { influencerId, commissionStatus, from, to, format } = req.query;
  const filter = {
    $or: [
      { influencerId: { $ne: null } },
      { couponCode: { $exists: true, $nin: [null, ''] } },
    ],
  };

  if (influencerId && /^[a-f\d]{24}$/i.test(String(influencerId))) {
    delete filter.$or;
    filter.influencerId = new mongoose.Types.ObjectId(String(influencerId));
  }
  if (commissionStatus === 'pending' || commissionStatus === 'paid') {
    filter.commissionStatus = commissionStatus;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from && !Number.isNaN(new Date(String(from)).getTime())) {
      const d = new Date(String(from));
      d.setHours(0, 0, 0, 0);
      filter.createdAt.$gte = d;
    }
    if (to && !Number.isNaN(new Date(String(to)).getTime())) {
      const d = new Date(String(to));
      d.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = d;
    }
    if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
  }

  const maxRows = format === 'csv' ? 5000 : 500;
  const [orders, influencers, payableAgg] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(maxRows)
      .populate('influencerId', 'name email phone payoutDetails status')
      .populate('user', 'name email'),
    Influencer.find().sort({ name: 1 }),
    Order.aggregate([
      { $match: { influencerId: { $ne: null }, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: '$influencerId',
          lifetimeEarned: { $sum: '$commissionEarned' },
          paidTotal: {
            $sum: { $cond: [{ $eq: ['$commissionStatus', 'paid'] }, '$commissionEarned', 0] },
          },
          pendingTotal: {
            $sum: { $cond: [{ $eq: ['$commissionStatus', 'pending'] }, '$commissionEarned', 0] },
          },
          pendingOrders: {
            $sum: { $cond: [{ $eq: ['$commissionStatus', 'pending'] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  if (format === 'csv') {
    const header = [
      'Date',
      'Order ID',
      'Order Status',
      'Customer',
      'Influencer',
      'Influencer Email',
      'Coupon Code',
      'Order Value (INR)',
      'Discount Given (INR)',
      'Commission Earned (INR)',
      'Commission Status',
      'Paid At',
    ];
    const rows = orders.map((o) => [
      o.createdAt ? new Date(o.createdAt).toISOString() : '',
      o.orderNo || String(o._id),
      o.status,
      o.user?.name || '',
      o.influencerId?.name || 'Store Coupon',
      o.influencerId?.email || '',
      o.couponCode || '',
      round2(o.totalPrice || 0),
      round2(o.discountAmount ?? o.discount ?? 0),
      o.status === 'cancelled' ? 0 : round2(o.commissionEarned || 0),
      o.status === 'cancelled' ? 'cancelled' : o.commissionStatus || 'pending',
      o.commissionPaidAt ? new Date(o.commissionPaidAt).toISOString() : '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="glamarc-commission-ledger.csv"');
    return res.send(csv);
  }

  const aggMap = new Map(payableAgg.map((r) => [String(r._id), r]));
  const payablesByInfluencer = influencers.map((inf) => {
    const a = aggMap.get(String(inf._id));
    return {
      influencerId: inf._id,
      name: inf.name,
      email: inf.email,
      phone: inf.phone,
      status: inf.status,
      payoutDetails: inf.payoutDetails,
      lifetimeEarned: round2(a?.lifetimeEarned || 0),
      paidTotal: round2(a?.paidTotal || 0),
      pendingTotal: round2(a?.pendingTotal || 0),
      pendingOrders: a?.pendingOrders || 0,
    };
  });

  res.json({ success: true, orders, payablesByInfluencer });
});

export const markCommissionsPaid = asyncHandler(async (req, res) => {
  const { orderIds, influencerId } = req.body;
  if (!orderIds?.length && !influencerId) {
    throw new ApiError(400, 'Provide orderIds or an influencerId to mark commissions as paid');
  }

  const filter = {
    status: { $ne: 'cancelled' },
    commissionStatus: 'pending',
  };
  if (orderIds?.length) filter._id = { $in: orderIds };
  if (influencerId) filter.influencerId = influencerId;
  else if (!orderIds?.length) filter.influencerId = { $ne: null };

  const pendingOrders = await Order.find(filter).select('_id orderNo commissionEarned influencerId');
  if (!pendingOrders.length) {
    return res.json({ success: true, updatedCount: 0, totalPaid: 0 });
  }

  const now = new Date();
  const ids = pendingOrders.map((o) => o._id);
  await Order.updateMany(
    { _id: { $in: ids }, commissionStatus: 'pending' },
    { $set: { commissionStatus: 'paid', commissionPaidAt: now } }
  );

  const totalPaid = round2(pendingOrders.reduce((s, o) => s + Number(o.commissionEarned || 0), 0));
  await recordAudit(req, {
    entityType: 'commission_payout',
    entityId: influencerId || 'bulk',
    action: 'mark_paid',
    changes: {
      updatedCount: pendingOrders.length,
      totalPaid,
      paidAt: now.toISOString(),
      orderNos: pendingOrders.slice(0, 100).map((o) => o.orderNo),
    },
  });

  res.json({
    success: true,
    updatedCount: pendingOrders.length,
    totalPaid,
    paidAt: now,
  });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const filter = {};
  if (
    ['influencer', 'coupon', 'product_commission', 'commission_payout'].includes(
      req.query.entityType
    )
  ) {
    filter.entityType = req.query.entityType;
  }
  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, logs });
});
