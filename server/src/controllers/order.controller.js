import crypto from 'crypto';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { env, razorpayConfigured } from '../config/env.js';
import Order, { ORDER_STATUS } from '../models/Order.js';
import Product from '../models/Product.js';
import { Cart } from '../models/Misc.js';
import { ApiError, asyncHandler, safeEqual } from '../utils/helpers.js';
import {
  evaluateCartWithCoupon,
  claimCouponAtomically,
  releaseCouponAtomically,
} from '../utils/pricing.js';

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const schemas = {
  create: z.object({
    items: z.array(z.object({ productId: oid, qty: z.number().int().min(1).max(10) })).min(1).max(40),
    shippingAddress: z.object({
      name: z.string().trim().min(2).max(80),
      phone: z.string().regex(/^[6-9]\d{9}$/),
      line1: z.string().trim().min(3).max(160),
      line2: z.string().trim().max(160).optional(),
      city: z.string().trim().min(2).max(60),
      state: z.string().trim().min(2).max(60),
      pincode: z.string().regex(/^[1-9]\d{5}$/),
    }),
    couponCode: z.string().trim().max(24).optional().or(z.literal('')),
    paymentMethod: z.enum(['razorpay', 'cod']),
  }),
  quote: z.object({
    items: z.array(z.object({ productId: oid, qty: z.number().int().min(1).max(10) })).max(40),
    couponCode: z.string().trim().max(24).optional().or(z.literal('')),
  }),
  validateCoupon: z.object({
    items: z.array(z.object({ productId: oid, qty: z.number().int().min(1).max(10) })).min(1).max(40),
    couponCode: z.string().trim().min(1, 'Enter a coupon code').max(24),
  }),
  verify: z.object({
    orderId: oid,
    razorpay_order_id: z.string().max(60),
    razorpay_payment_id: z.string().max(60),
    razorpay_signature: z.string().max(200),
  }),
  mockPay: z.object({
    orderId: oid,
  }),
  status: z.object({
    status: z.enum(ORDER_STATUS),
    trackingNote: z.string().max(200).optional(),
  }),
};

// Ephemeral per-process secret for dev-only mock payments (never static, never used in production)
const MOCK_HMAC_SECRET = crypto.randomBytes(32).toString('hex');
const getHmacSecret = () => {
  if (razorpayConfigured()) return env.RAZORPAY_KEY_SECRET;
  if (env.PAYMENT_MOCK && !env.isProd) return MOCK_HMAC_SECRET;
  return null;
};

let rzp;
const getRazorpay = () => {
  if (!rzp) rzp = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
  return rzp;
};

// ---- helpers ----
async function priceLines(items) {
  const ids = items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: ids }, isActive: true });
  const map = new Map(products.map((p) => [String(p._id), p]));
  const merged = new Map();
  for (const i of items) merged.set(i.productId, Math.min(10, (merged.get(i.productId) || 0) + i.qty));
  return [...merged].map(([id, qty]) => {
    const p = map.get(id);
    if (!p) throw new ApiError(400, 'A product in your cart is no longer available');
    if (p.stock < qty) throw new ApiError(400, p.stock ? `Only ${p.stock} left of "${p.name}"` : `"${p.name}" is out of stock`);
    return { product: p, price: p.price, qty };
  });
}

async function reserveStock(lines) {
  const done = [];
  try {
    for (const l of lines) {
      const r = await Product.updateOne({ _id: l.product._id, stock: { $gte: l.qty } }, { $inc: { stock: -l.qty } });
      if (r.modifiedCount !== 1) throw new ApiError(409, `"${l.product.name}" just went out of stock`);
      done.push(l);
    }
  } catch (e) {
    await Promise.all(done.map((l) => Product.updateOne({ _id: l.product._id }, { $inc: { stock: l.qty } })));
    throw e;
  }
}

export async function restoreStock(order) {
  const r = await Order.updateOne({ _id: order._id, stockRestored: false }, { $set: { stockRestored: true } });
  if (r.modifiedCount === 1) {
    await Promise.all(order.items.map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty, sold: -i.qty } })));
  }
  if (order.couponCode) {
    const cr = await Order.updateOne(
      { _id: order._id, couponReleased: { $ne: true } },
      { $set: { couponReleased: true } }
    );
    if (cr.modifiedCount === 1) {
      await releaseCouponAtomically(order.couponCode, order.user);
    }
  }
}

async function markPaid(order, paymentId) {
  if (order.payment.status === 'paid') return order;
  order.payment.status = 'paid';
  order.payment.razorpayPaymentId = paymentId;
  order.payment.paidAt = new Date();
  if (order.status === 'pending') order.status = 'confirmed';
  await order.save();
  return order;
}

async function finalizeOrderSideEffects(order) {
  await Cart.updateOne({ user: order.user }, { $set: { items: [] } });
}

async function buildQuoteLines(rawItems) {
  if (!rawItems.length) return [];
  const products = await Product.find({ _id: { $in: rawItems.map((i) => i.productId) }, isActive: true });
  const map = new Map(products.map((p) => [String(p._id), p]));
  const merged = new Map();
  for (const i of rawItems) {
    if (map.has(i.productId)) {
      merged.set(i.productId, Math.min(10, (merged.get(i.productId) || 0) + i.qty));
    }
  }
  return [...merged].map(([id, qty]) => {
    const p = map.get(id);
    return { product: p, price: p.price, qty };
  });
}

// ---- public/user ----
export const validateCoupon = asyncHandler(async (req, res) => {
  const lines = await buildQuoteLines(req.body.items);
  if (!lines.length) throw new ApiError(400, 'No valid products in your cart');
  const t = await evaluateCartWithCoupon({
    lines,
    couponCode: req.body.couponCode,
    user: req.user || null,
  });
  res.json({
    success: true,
    valid: true,
    code: t.coupon.code,
    influencerId: t.influencer?._id || null,
    discountType: t.coupon.discountType,
    discountValue: t.coupon.discountValue,
    scope: t.coupon.scope,
    discount: t.discountAmount,
    discountAmount: t.discountAmount,
    applicableProductIds: t.applicableProductIds,
    applicableItems: t.applicableItems,
    itemsPrice: t.itemsPrice,
    shippingPrice: t.shippingPrice,
    totalPrice: t.totalPrice,
    freeShippingMin: env.FREE_SHIPPING_MIN,
    coupon: {
      code: t.coupon.code,
      description: t.coupon.description || '',
      discountType: t.coupon.discountType,
      discountValue: t.coupon.discountValue,
      scope: t.coupon.scope,
    },
  });
});

export const quote = asyncHandler(async (req, res) => {
  const lines = await buildQuoteLines(req.body.items);
  const t = await evaluateCartWithCoupon({
    lines,
    couponCode: req.body.couponCode,
    user: req.user || null,
  });
  res.json({
    success: true,
    itemsPrice: t.itemsPrice,
    discount: t.discountAmount,
    discountAmount: t.discountAmount,
    applicableProductIds: t.applicableProductIds,
    shippingPrice: t.shippingPrice,
    totalPrice: t.totalPrice,
    freeShippingMin: env.FREE_SHIPPING_MIN,
    coupon: t.coupon && {
      code: t.coupon.code,
      description: t.coupon.description || '',
      discountType: t.coupon.discountType,
      discountValue: t.coupon.discountValue,
      scope: t.coupon.scope,
    },
  });
});

const hasPriorPaidOrder = async (userId) =>
  Boolean(
    userId &&
      (await Order.exists({
        user: userId,
        status: { $ne: 'cancelled' },
        'payment.status': 'paid',
      }))
  );

export const paymentConfig = asyncHandler(async (req, res) =>
  res.json({
    success: true,
    keyId: env.RAZORPAY_KEY_ID || null,
    razorpayEnabled: razorpayConfigured() || env.PAYMENT_MOCK,
    mock: env.PAYMENT_MOCK && !razorpayConfigured(),
    codEnabled: env.COD_ENABLED,
    codUnlocked: req.user ? await hasPriorPaidOrder(req.user._id) : false,
    freeShippingMin: env.FREE_SHIPPING_MIN,
    shippingFee: env.SHIPPING_FEE,
  })
);

export const createOrder = asyncHandler(async (req, res) => {
  const { items, shippingAddress, couponCode, paymentMethod } = req.body;
  if (paymentMethod === 'cod') {
    if (!env.COD_ENABLED) throw new ApiError(400, 'Cash on delivery is not available');
    if (!(await hasPriorPaidOrder(req.user._id))) {
      throw new ApiError(403, 'Cash on Delivery is locked for your first order. Please pay online to unlock COD.');
    }
  }
  const useMock = paymentMethod === 'razorpay' && !razorpayConfigured() && env.PAYMENT_MOCK;
  if (paymentMethod === 'razorpay' && !razorpayConfigured() && !useMock) throw new ApiError(503, 'Online payments are not configured yet');

  const lines = await priceLines(items);
  const totals = await evaluateCartWithCoupon({
    lines,
    couponCode: couponCode || undefined,
    user: req.user,
    shippingPhone: shippingAddress.phone,
  });

  let couponClaimed = false;
  if (totals.coupon) {
    await claimCouponAtomically(totals.coupon, req.user._id);
    couponClaimed = true;
  }

  let stockReserved = false;
  let order;
  try {
    await reserveStock(lines);
    stockReserved = true;

    order = await Order.create({
      user: req.user._id,
      items: lines.map((l) => ({
        product: l.product._id,
        name: l.product.name,
        slug: l.product.slug,
        image: l.product.images?.[0],
        price: l.price,
        qty: l.qty,
        commissionPercent: Number(l.product.commissionPercent || 0),
      })),
      shippingAddress,
      itemsPrice: totals.itemsPrice,
      discount: totals.discountAmount,
      discountAmount: totals.discountAmount,
      couponCode: totals.coupon?.code,
      influencerId: totals.influencer?._id || null,
      commissionEarned: totals.commissionEarned,
      commissionStatus: 'pending',
      commissionPaidAt: null,
      shippingPrice: totals.shippingPrice,
      totalPrice: totals.totalPrice,
      paymentMethod,
      status: paymentMethod === 'cod' ? 'confirmed' : 'pending',
    });
    await Promise.all(lines.map((l) => Product.updateOne({ _id: l.product._id }, { $inc: { sold: l.qty } })));

    if (paymentMethod === 'cod') {
      await finalizeOrderSideEffects(order);
      return res.status(201).json({ success: true, order });
    }

    // Razorpay: amount is ALWAYS computed server-side, in paise
    const amount = Math.round(order.totalPrice * 100);
    let rzpOrderId;
    if (useMock) rzpOrderId = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
    else {
      const ro = await getRazorpay().orders.create({
        amount,
        currency: 'INR',
        receipt: order.orderNo,
        notes: { orderId: String(order._id) },
      });
      rzpOrderId = ro.id;
    }
    order.payment.razorpayOrderId = rzpOrderId;
    await order.save();

    res.status(201).json({
      success: true,
      order,
      razorpay: {
        keyId: env.RAZORPAY_KEY_ID || 'mock',
        orderId: rzpOrderId,
        amount,
        currency: 'INR',
        mock: useMock,
        prefill: { name: req.user.name, email: req.user.email, contact: shippingAddress.phone },
      },
    });
  } catch (e) {
    if (order) {
      order.status = 'cancelled';
      await order.save();
      await restoreStock(order);
    } else {
      if (stockReserved) {
        await Promise.all(lines.map((l) => Product.updateOne({ _id: l.product._id }, { $inc: { stock: l.qty } })));
      }
      if (couponClaimed && totals.coupon) {
        await releaseCouponAtomically(totals.coupon.code, req.user._id);
      }
    }
    throw e.status ? e : new ApiError(502, 'Could not start payment. Please try again.');
  }
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const order = await Order.findOne({ _id: orderId, user: req.user._id });
  if (!order || order.payment.razorpayOrderId !== razorpay_order_id) throw new ApiError(404, 'Order not found');
  if (order.payment.status === 'paid') return res.json({ success: true, order });
  if (order.status === 'cancelled') throw new ApiError(400, 'This order was cancelled');

  const secret = getHmacSecret();
  if (!secret) throw new ApiError(503, 'Online payments are not configured');
  const expected = crypto.createHmac('sha256', secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
  if (!safeEqual(expected, razorpay_signature)) {
    order.payment.status = 'failed';
    await order.save();
    throw new ApiError(400, 'Payment verification failed');
  }
  await markPaid(order, razorpay_payment_id);
  await finalizeOrderSideEffects(order);
  res.json({ success: true, order });
});

// DEV ONLY: pretends to be Razorpay when PAYMENT_MOCK=true and no keys are set
export const mockPay = asyncHandler(async (req, res) => {
  if (!env.PAYMENT_MOCK || env.isProd || razorpayConfigured()) throw new ApiError(404, 'Not found');
  const order = await Order.findOne({ _id: req.body.orderId, user: req.user._id });
  if (!order?.payment.razorpayOrderId) throw new ApiError(404, 'Order not found');
  const paymentId = `pay_mock_${crypto.randomBytes(6).toString('hex')}`;
  const signature = crypto.createHmac('sha256', MOCK_HMAC_SECRET).update(`${order.payment.razorpayOrderId}|${paymentId}`).digest('hex');
  res.json({ success: true, razorpay_order_id: order.payment.razorpayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature });
});

// Razorpay -> server (server-to-server). Body is RAW (see app.js). Authenticated by HMAC signature.
export const webhook = asyncHandler(async (req, res) => {
  const sig = req.get('x-razorpay-signature');
  if (!env.RAZORPAY_WEBHOOK_SECRET || !sig) return res.status(400).json({ success: false });
  const expected = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(req.body).digest('hex');
  if (!safeEqual(expected, sig)) return res.status(400).json({ success: false });

  const event = JSON.parse(req.body.toString('utf8'));
  const pay = event?.payload?.payment?.entity;
  if (pay?.order_id) {
    const order = await Order.findOne({ 'payment.razorpayOrderId': pay.order_id });
    if (order) {
      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        if (order.payment.status !== 'paid' && Math.round(order.totalPrice * 100) === pay.amount) {
          await markPaid(order, pay.id);
          await finalizeOrderSideEffects(order);
        }
      } else if (event.event === 'payment.failed' && order.payment.status === 'pending') {
        order.payment.status = 'failed';
        await order.save();
      }
    }
  }
  res.json({ success: true });
});

export const myOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ success: true, orders });
});

export const getOrder = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
  const order = await Order.findOne(filter)
    .populate('user', 'name email phone')
    .populate('influencerId', 'name email phone');
  if (!order) throw new ApiError(404, 'Order not found');
  res.json({ success: true, order });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) throw new ApiError(404, 'Order not found');
  if (!['pending', 'confirmed'].includes(order.status)) throw new ApiError(400, 'This order can no longer be cancelled');
  order.status = 'cancelled';
  await order.save();
  await restoreStock(order);
  res.json({ success: true, order });
});

// ---- admin ----
export const adminListOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 20;
  const filter = {};
  if (ORDER_STATUS.includes(req.query.status)) filter.status = req.query.status;
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name email')
      .populate('influencerId', 'name email'),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, orders, total, pages: Math.ceil(total / limit), page });
});

export const adminUpdateStatus = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found');
  const { status, trackingNote } = req.body;
  if (order.status === 'cancelled') throw new ApiError(400, 'Cancelled orders cannot be changed');
  order.status = status;
  if (trackingNote !== undefined) order.trackingNote = trackingNote;
  if (status === 'delivered') {
    order.deliveredAt = new Date();
    if (order.paymentMethod === 'cod') {
      order.payment.status = 'paid';
      order.payment.paidAt = new Date();
    }
  }
  await order.save();
  if (status === 'cancelled') await restoreStock(order);
  res.json({ success: true, order });
});

// Called on an interval: abandons unpaid Razorpay orders older than 30 minutes and frees stock
export async function expireStaleOrders() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  const stale = await Order.find({ paymentMethod: 'razorpay', 'payment.status': { $in: ['pending', 'failed'] }, status: 'pending', createdAt: { $lt: cutoff } }).limit(100);
  for (const o of stale) {
    o.status = 'cancelled';
    await o.save();
    await restoreStock(o);
  }
  return stale.length;
}
