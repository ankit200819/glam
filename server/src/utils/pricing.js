import { env } from '../config/env.js';
import { Coupon, CouponRedemption, Influencer } from '../models/Misc.js';
import { ApiError, round2 } from './helpers.js';

export const COUPON_CODE_RX = /^[A-Z0-9]{2,24}$/;

export function sanitizeCouponCode(raw) {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw !== 'string') {
    throw new ApiError(400, 'Invalid coupon code — only letters and numbers are allowed');
  }
  const code = raw.trim().toUpperCase();
  if (!code) return '';
  if (!COUPON_CODE_RX.test(code)) {
    throw new ApiError(400, 'Invalid coupon code — only letters and numbers are allowed');
  }
  return code;
}

const normPhone = (p) => {
  if (!p) return '';
  const digits = String(p).replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

export function checkSelfReferral(influencer, user, shippingPhone) {
  if (!influencer) return;
  const infEmail = (influencer.email || '').trim().toLowerCase();
  const infPhone = normPhone(influencer.phone);

  if (user) {
    const userEmail = (user.email || '').trim().toLowerCase();
    const userPhone = normPhone(user.phone);
    if (infEmail && userEmail && infEmail === userEmail) {
      throw new ApiError(403, 'Influencers cannot use their own coupon code');
    }
    if (infPhone && userPhone && infPhone === userPhone) {
      throw new ApiError(403, 'Influencers cannot use their own coupon code');
    }
  }
  const shipPh = normPhone(shippingPhone);
  if (infPhone && shipPh && infPhone === shipPh) {
    throw new ApiError(403, 'Influencers cannot use their own coupon code');
  }
}

// FIXED RULE (permanent): when an order uses an influencer's coupon, commission is earned on the ENTIRE order:
// sum over EVERY line item in the order of (line.price * line.qty * line.product.commissionPercent / 100),
// regardless of which items the coupon actually discounted.
export function computeOrderCommission(lines, hasInfluencer) {
  if (!hasInfluencer) return 0;
  return round2(
    lines.reduce((sum, l) => {
      const pct = Math.max(0, Math.min(100, Number(l.product?.commissionPercent ?? l.commissionPercent ?? 0)));
      return sum + (Number(l.price) * Number(l.qty) * pct) / 100;
    }, 0)
  );
}

export async function evaluateCartWithCoupon({ lines, couponCode, user = null, shippingPhone = null }) {
  const itemsPrice = round2(lines.reduce((s, l) => s + l.price * l.qty, 0));
  const code = sanitizeCouponCode(couponCode);

  if (!code) {
    const shippingPrice = itemsPrice >= env.FREE_SHIPPING_MIN || itemsPrice === 0 ? 0 : env.SHIPPING_FEE;
    return {
      itemsPrice,
      discount: 0,
      discountAmount: 0,
      coupon: null,
      influencer: null,
      applicableProductIds: [],
      applicableItems: [],
      commissionEarned: 0,
      shippingPrice,
      totalPrice: round2(itemsPrice + shippingPrice),
    };
  }

  const coupon = await Coupon.findOne({ code });
  if (!coupon || !coupon.isActive) throw new ApiError(400, 'Invalid or inactive coupon code');
  if (coupon.expiryDate && coupon.expiryDate.getTime() <= Date.now()) {
    throw new ApiError(400, 'This coupon has expired');
  }
  if (coupon.usageLimit != null && coupon.timesUsed >= coupon.usageLimit) {
    throw new ApiError(400, 'Coupon usage limit reached');
  }

  let influencer = null;
  if (coupon.influencerId) {
    influencer = await Influencer.findById(coupon.influencerId);
    if (!influencer || influencer.status !== 'active') {
      throw new ApiError(400, 'This coupon is currently inactive');
    }
    checkSelfReferral(influencer, user, shippingPhone);
  }

  if (user && coupon.perCustomerLimit != null) {
    const redemption = await CouponRedemption.findOne({ couponId: coupon._id, userId: user._id });
    if ((redemption?.count || 0) >= coupon.perCustomerLimit) {
      throw new ApiError(400, 'You have already used this coupon the maximum number of times');
    }
  }

  let eligibleLines = lines;
  if (coupon.scope === 'items') {
    const allowedSet = new Set((coupon.applicableProductIds || []).map((id) => String(id)));
    eligibleLines = lines.filter((l) => allowedSet.has(String(l.product._id)));
    if (eligibleLines.length === 0) {
      throw new ApiError(400, 'This coupon does not apply to any items in your bag');
    }
  }

  const eligibleSubtotal = round2(eligibleLines.reduce((s, l) => s + l.price * l.qty, 0));
  const rawFlat = Number(coupon.discountValue || 0);
  const discountAmount = Math.min(round2(rawFlat), eligibleSubtotal, itemsPrice);
  const applicableProductIds = eligibleLines.map((l) => String(l.product._id));
  const applicableItems = eligibleLines.map((l) => ({
    productId: String(l.product._id),
    name: l.product.name,
    price: l.price,
    qty: l.qty,
  }));

  const commissionEarned = computeOrderCommission(lines, Boolean(influencer));
  const afterDiscount = round2(itemsPrice - discountAmount);
  const shippingPrice = afterDiscount >= env.FREE_SHIPPING_MIN || itemsPrice === 0 ? 0 : env.SHIPPING_FEE;

  return {
    itemsPrice,
    discount: discountAmount,
    discountAmount,
    coupon,
    influencer,
    applicableProductIds,
    applicableItems,
    commissionEarned,
    shippingPrice,
    totalPrice: round2(afterDiscount + shippingPrice),
  };
}

// Atomic reservation of global usageLimit AND perCustomerLimit to prevent concurrent checkout overuse races
export async function claimCouponAtomically(coupon, userId) {
  const now = new Date();
  const updatedCoupon = await Coupon.findOneAndUpdate(
    {
      _id: coupon._id,
      isActive: true,
      $and: [
        { $or: [{ expiryDate: null }, { expiryDate: { $exists: false } }, { expiryDate: { $gt: now } }] },
        { $or: [{ usageLimit: null }, { $expr: { $lt: ['$timesUsed', '$usageLimit'] } }] },
      ],
    },
    { $inc: { timesUsed: 1 } },
    { returnDocument: 'after' }
  );
  if (!updatedCoupon) {
    throw new ApiError(409, 'Coupon usage limit reached or expired');
  }

  if (userId && coupon.perCustomerLimit != null) {
    try {
      await CouponRedemption.updateOne(
        { couponId: coupon._id, userId },
        { $setOnInsert: { count: 0 } },
        { upsert: true }
      );
    } catch (err) {
      if (err?.code !== 11000) {
        await Coupon.updateOne({ _id: coupon._id, timesUsed: { $gt: 0 } }, { $inc: { timesUsed: -1 } });
        throw err;
      }
    }

    const claimed = await CouponRedemption.findOneAndUpdate(
      { couponId: coupon._id, userId, count: { $lt: coupon.perCustomerLimit } },
      { $inc: { count: 1 } },
      { returnDocument: 'after' }
    );
    if (!claimed) {
      await Coupon.updateOne({ _id: coupon._id, timesUsed: { $gt: 0 } }, { $inc: { timesUsed: -1 } });
      throw new ApiError(409, 'You have already used this coupon the maximum number of times');
    }
  }

  return updatedCoupon;
}

export async function releaseCouponAtomically(couponCode, userId) {
  if (!couponCode) return;
  const coupon = await Coupon.findOneAndUpdate(
    { code: String(couponCode).toUpperCase(), timesUsed: { $gt: 0 } },
    { $inc: { timesUsed: -1 } },
    { returnDocument: 'after' }
  );
  const cId = coupon?._id || (await Coupon.findOne({ code: String(couponCode).toUpperCase() }).select('_id'))?._id;
  if (cId && userId) {
    await CouponRedemption.updateOne({ couponId: cId, userId, count: { $gt: 0 } }, { $inc: { count: -1 } });
  }
}
