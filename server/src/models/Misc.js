import mongoose from 'mongoose';

const influencerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120, index: true },
    phone: { type: String, trim: true, maxlength: 16, default: '', index: true },
    payoutDetails: {
      method: { type: String, enum: ['upi', 'bank'], default: 'upi' },
      upiId: { type: String, trim: true, maxlength: 120, default: '' },
      bankInfo: { type: String, trim: true, maxlength: 300, default: '' },
    },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
  },
  { timestamps: true }
);
export const Influencer = mongoose.model('Influencer', influencerSchema);

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9]{2,24}$/,
      maxlength: 24,
      index: true,
    },
    influencerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Influencer', default: null, index: true },
    description: { type: String, maxlength: 120, default: '' },
    discountType: { type: String, enum: ['flat'], default: 'flat' },
    discountValue: { type: Number, required: true, min: 1 },
    scope: { type: String, enum: ['order', 'items'], default: 'order' },
    applicableProductIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    usageLimit: { type: Number, default: null, min: 1 }, // null = unlimited
    timesUsed: { type: Number, default: 0, min: 0 },
    perCustomerLimit: { type: Number, default: 1, min: 1 },
    expiryDate: { type: Date, default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
export const Coupon = mongoose.model('Coupon', couponSchema);

const couponRedemptionSchema = new mongoose.Schema(
  {
    couponId: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    count: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
couponRedemptionSchema.index({ couponId: 1, userId: 1 }, { unique: true });
export const CouponRedemption = mongoose.model('CouponRedemption', couponRedemptionSchema);

const auditLogSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminEmail: { type: String, required: true, lowercase: true, trim: true },
    entityType: {
      type: String,
      enum: ['influencer', 'coupon', 'product_commission', 'commission_payout'],
      required: true,
      index: true,
    },
    entityId: { type: String, required: true, index: true },
    action: { type: String, required: true, maxlength: 60 },
    changes: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);
auditLogSchema.index({ createdAt: -1 });
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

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

const emailOtpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);
export const EmailOtp = mongoose.model('EmailOtp', emailOtpSchema);

const glamStorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    city: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    quote: { type: String, required: true, trim: true, minlength: 4, maxlength: 260 },
    photo: { type: String, required: true, trim: true, maxlength: 500 },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
export const GlamStory = mongoose.model('GlamStory', glamStorySchema);

const instaPostSchema = new mongoose.Schema(
  {
    link: { type: String, required: true, trim: true, maxlength: 500 },
    image: { type: String, required: true, trim: true, maxlength: 500 },
    caption: { type: String, trim: true, maxlength: 120, default: 'Glamarc on Instagram' },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
export const InstaPost = mongoose.model('InstaPost', instaPostSchema);

const searchConfigSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    popularSearches: [{ type: String, trim: true, maxlength: 40 }],
    trendingNow: [
      {
        label: { type: String, required: true, trim: true, maxlength: 40 },
        image: { type: String, trim: true, maxlength: 500, default: '' },
        link: { type: String, trim: true, maxlength: 300, default: '/shop' },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);
export const SearchConfig = mongoose.model('SearchConfig', searchConfigSchema);
