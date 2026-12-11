import { env } from '../config/env.js';
import { Coupon } from '../models/Misc.js';
import { ApiError, round2 } from './helpers.js';

export async function evaluateCoupon(code, subtotal) {
  if (!code) return { discount: 0, coupon: null };
  const coupon = await Coupon.findOne({ code: String(code).trim().toUpperCase(), isActive: true });
  if (!coupon) throw new ApiError(400, 'Invalid coupon code');
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw new ApiError(400, 'Coupon has expired');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw new ApiError(400, 'Coupon usage limit reached');
  if (subtotal < coupon.minOrder) throw new ApiError(400, `Add items worth ₹${coupon.minOrder} to use this coupon`);

  let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount > 0) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(round2(discount), subtotal);
  return { discount, coupon };
}

export async function computeTotals(lines, couponCode) {
  const itemsPrice = round2(lines.reduce((s, l) => s + l.price * l.qty, 0));
  const { discount, coupon } = await evaluateCoupon(couponCode, itemsPrice);
  const afterDiscount = itemsPrice - discount;
  const shippingPrice = afterDiscount >= env.FREE_SHIPPING_MIN || itemsPrice === 0 ? 0 : env.SHIPPING_FEE;
  return { itemsPrice, discount, coupon, shippingPrice, totalPrice: round2(afterDiscount + shippingPrice) };
}
