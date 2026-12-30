// Usage: npm run seed            -> creates admin + sample products + coupons (skips if they exist)
//        npm run seed -- --fresh -> wipes products & coupons first
import { env, assertEnv } from '../config/env.js';
import { connectDB } from '../config/db.js';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Product from '../models/Product.js';
import { Coupon, Influencer } from '../models/Misc.js';

assertEnv();

if (env.isProd && !process.argv.includes('--allow-production')) {
  console.error('Refusing to run dev seed script in production. Pass --allow-production if intentional.');
  process.exit(1);
}

await connectDB();

const fresh = process.argv.includes('--fresh');
if (fresh) {
  await Product.deleteMany({});
  await Coupon.deleteMany({});
  await Influencer.deleteMany({});
}

const WEAK_PASSWORDS = ['ChangeThisAdminPass#2026', 'password123', 'admin12345'];
if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10 || WEAK_PASSWORDS.includes(env.ADMIN_PASSWORD)) {
  console.error('Set a strong ADMIN_PASSWORD (min 10 chars, non-placeholder) in server/.env before seeding.');
  process.exit(1);
}
if (!(await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() }))) {
  await User.create({ name: env.ADMIN_NAME, email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD, role: 'admin' });
  console.log(`[seed] admin created: ${env.ADMIN_EMAIL}`);
} else console.log('[seed] admin already exists');

// images live in client/public/products/*.webp (served by the React app); replace via Admin -> Products
const img = (n) => `/products/${n}.webp`;
const P = [
  { name: 'Turquoise Drop Earrings', category: 'Earrings', price: 799, mrp: 999, commissionPercent: 12, images: [img('turquoise-drop')], stock: 40, rating: 4.8, numReviews: 12000, badge: 'Hot', isBestSeller: true, isFeatured: true, tags: ['turquoise', 'drop', 'party'], material: 'Gold plated alloy' },
  { name: 'Pink Crystal Earrings', category: 'Earrings', price: 779, mrp: 999, commissionPercent: 12, images: [img('pink-crystal')], stock: 35, rating: 4.8, numReviews: 9000, badge: 'Trending', isBestSeller: true, isFeatured: true, tags: ['pink', 'crystal', 'gift'], material: 'Rose gold plated, glass crystal' },
  { name: 'Silver Loop Earrings', category: 'Earrings', price: 1299, mrp: 1699, commissionPercent: 10, images: [img('silver-loop')], stock: 25, rating: 4.8, numReviews: 11000, isBestSeller: true, isFeatured: true, tags: ['silver', 'hoop', 'minimal'], material: 'Anti-tarnish silver finish' },
  { name: 'Diamond Pendant Necklace', category: 'Necklaces', price: 2499, mrp: 3999, commissionPercent: 15, images: [img('diamond-pendant')], stock: 18, rating: 4.8, numReviews: 13000, badge: 'Hot', isBestSeller: true, isFeatured: true, tags: ['diamond', 'pendant', 'bridal'], material: 'American diamond, silver finish' },
  { name: 'Blush Bow Pearl Earrings', category: 'Earrings', price: 649, mrp: 899, commissionPercent: 10, images: [img('bow-pearl')], stock: 50, rating: 4.7, numReviews: 4300, badge: 'New', isFeatured: true, tags: ['bow', 'pearl', 'cute'], material: 'Pearl, silver finish' },
  { name: 'Rose Gold Stacking Rings (Set of 3)', category: 'Rings', price: 899, mrp: 1299, commissionPercent: 12, images: [img('rings')], stock: 30, rating: 4.6, numReviews: 2100, badge: 'Trending', isFeatured: true, tags: ['rings', 'stack', 'rose gold'], material: 'Rose gold plated' },
  { name: 'Sparkle Link Bracelet', category: 'Bracelets', price: 999, mrp: 1499, commissionPercent: 10, images: [img('bracelet')], stock: 22, rating: 4.7, numReviews: 3100, tags: ['bracelet', 'link', 'sparkle'], material: 'Gold plated, zircon' },
  { name: 'Rosewood Cat-Eye Sunglasses', category: 'Sunglasses', price: 1199, mrp: 1799, commissionPercent: 10, images: [img('sunglasses')], stock: 28, rating: 4.5, numReviews: 1800, badge: 'New', tags: ['sunglasses', 'cat eye', 'uv400'], material: 'UV400 lens' },
  { name: 'Glam Gift Box - Blush Edition', category: 'Gifts', price: 1499, mrp: 1999, commissionPercent: 15, images: [img('gift-box')], stock: 15, rating: 4.9, numReviews: 950, badge: 'Limited', tags: ['gift', 'box', 'hamper'], material: 'Curated jewellery set' },
];

if ((await Product.countDocuments()) === 0) {
  for (const p of P) await Product.create({ ...p, isTemp: true });
  console.log(`[seed] ${P.length} temporary products created (auto-removed when first real product is added)`);
} else console.log('[seed] products exist - skipped (use --fresh to reset)');

let sampleInf = await Influencer.findOne({ email: 'aarohi.creator@example.com' });
if (!sampleInf) {
  sampleInf = await Influencer.create({
    name: 'Aarohi Kapoor',
    email: 'aarohi.creator@example.com',
    phone: '9898989898',
    payoutDetails: { method: 'upi', upiId: 'aarohi@upi', bankInfo: '' },
    status: 'active',
  });
}

const C = [
  { code: 'GLAM10', description: 'Flat ₹100 off your order', discountType: 'flat', discountValue: 100, scope: 'order', perCustomerLimit: 5, isActive: true },
  { code: 'WELCOME100', description: 'Flat ₹100 welcome offer', discountType: 'flat', discountValue: 100, scope: 'order', perCustomerLimit: 1, isActive: true },
  { code: 'AAROHI150', influencerId: sampleInf._id, description: 'Flat ₹150 off with Aarohi', discountType: 'flat', discountValue: 150, scope: 'order', perCustomerLimit: 2, isActive: true },
];
for (const c of C) {
  await Coupon.updateOne({ code: c.code }, { $set: c }, { upsert: true });
}
console.log('[seed] coupons ready: GLAM10, WELCOME100, AAROHI150');

await mongoose.disconnect();
