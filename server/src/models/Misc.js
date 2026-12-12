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

export const CONTACT_STATUS = ['new', 'read', 'resolved'];
const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 16 },
    orderNo: { type: String, trim: true, maxlength: 32 },
    subject: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
    status: { type: String, enum: CONTACT_STATUS, default: 'new', index: true },
  },
  { timestamps: true }
);
contactMessageSchema.index({ status: 1, createdAt: -1 });
export const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);
