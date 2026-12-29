import mongoose from 'mongoose';

export const ORDER_STATUS = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String,
    slug: String,
    image: String,
    price: { type: Number, required: true },
    qty: { type: Number, required: true, min: 1, max: 10 },
    commissionPercent: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNo: { type: String, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [itemSchema], required: true },
    shippingAddress: {
      name: String,
      phone: String,
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    itemsPrice: Number,
    discount: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, uppercase: true, trim: true },
    influencerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Influencer', default: null, index: true },
    commissionEarned: { type: Number, default: 0, min: 0 },
    commissionStatus: { type: String, enum: ['pending', 'paid'], default: 'pending', index: true },
    commissionPaidAt: { type: Date, default: null },
    couponReleased: { type: Boolean, default: false },
    shippingPrice: { type: Number, default: 0 },
    totalPrice: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['razorpay', 'cod'], required: true },
    payment: {
      status: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
      razorpayOrderId: { type: String, index: true, sparse: true },
      razorpayPaymentId: String,
      paidAt: Date,
    },
    status: { type: String, enum: ORDER_STATUS, default: 'pending', index: true },
    stockRestored: { type: Boolean, default: false },
    trackingNote: { type: String, maxlength: 200 },
    deliveredAt: Date,
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ influencerId: 1, commissionStatus: 1, createdAt: -1 });

orderSchema.pre('validate', function () {
  if (!this.orderNo) {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    this.orderNo = `GLM-${ymd}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }
});

export default mongoose.model('Order', orderSchema);
