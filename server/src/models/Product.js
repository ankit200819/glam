import mongoose from 'mongoose';
import { slugify, randomSuffix } from '../utils/helpers.js';

export const CATEGORIES = ['Rings', 'Earrings', 'Necklaces', 'Bracelets', 'Watches', 'Sunglasses', 'Gifts'];
export const BADGES = ['', 'Hot', 'New', 'Trending', 'Limited'];

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, unique: true, index: true },
    description: { type: String, default: '', maxlength: 3000 },
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    price: { type: Number, required: true, min: 1 }, // selling price (INR)
    mrp: { type: Number, required: true, min: 1 }, // struck-through price
    commissionPercent: { type: Number, default: 0, min: 0, max: 100 }, // admin-set creator commission %
    images: { type: [String], validate: (v) => v.length <= 8 },
    stock: { type: Number, default: 0, min: 0 },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    numReviews: { type: Number, default: 0, min: 0 },
    badge: { type: String, enum: BADGES, default: '' },
    tags: [{ type: String, trim: true, lowercase: true }],
    material: { type: String, default: '', maxlength: 80 },
    isFeatured: { type: Boolean, default: false },
    isBestSeller: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    isTemp: { type: Boolean, default: false, index: true },
    sold: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

productSchema.virtual('discountPercent').get(function () {
  return this.mrp > this.price ? Math.round(((this.mrp - this.price) / this.mrp) * 100) : 0;
});

productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ category: 1, isActive: 1, price: 1 });
productSchema.index({ isBestSeller: 1, isActive: 1, sold: -1 });

productSchema.pre('validate', function () {
  if (!this.slug) this.slug = `${slugify(this.name)}-${randomSuffix(4)}`;
  if (this.mrp < this.price) this.mrp = this.price;
});

export default mongoose.model('Product', productSchema);
