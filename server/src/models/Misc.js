import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 24 },
    description: { type: String, maxlength: 120, default: '' },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 1 },
    maxDiscount: { type: Number, default: 0 }, // 0 = no cap (percent type)
    minOrder: { type: Number, default: 0 },
    usageLimit: { type: Number, default: 0 }, // 0 = unlimited
    usedCount: { type: Number, default: 0 },
    expiresAt: Date,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const Coupon = mongoose.model('Coupon', couponSchema);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        qty: { type: Number, min: 1, max: 10, default: 1 },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);
export const Cart = mongoose.model('Cart', cartSchema);

const newsletterSchema = new mongoose.Schema(
  { email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 } },
  { timestamps: true }
);
export const Newsletter = mongoose.model('Newsletter', newsletterSchema);
