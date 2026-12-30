import { z } from 'zod';
import Product, { CATEGORIES, BADGES } from '../models/Product.js';
import { ApiError, asyncHandler, escapeRegex, round2 } from '../utils/helpers.js';
import { recordAudit } from '../utils/audit.js';

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const schemas = {
  list: z.object({
    q: z.string().trim().max(60).optional(),
    category: z.enum(CATEGORIES).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(['new', 'price-asc', 'price-desc', 'popular', 'discount']).default('new'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(48).default(12),
    featured: z.enum(['true', 'false']).optional(),
    bestseller: z.enum(['true', 'false']).optional(),
    ids: z.string().max(600).optional(),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().max(3000).optional(),
    category: z.enum(CATEGORIES),
    price: z.coerce.number().min(1),
    mrp: z.coerce.number().min(1),
    commissionPercent: z.coerce.number().min(0).max(100).optional(),
    images: z.array(z.string().max(500)).max(8).default([]),
    stock: z.coerce.number().int().min(0).default(0),
    badge: z.enum(BADGES).optional(),
    tags: z.array(z.string().trim().max(30)).max(12).optional(),
    material: z.string().max(80).optional(),
    isFeatured: z.boolean().optional(),
    isBestSeller: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
  id: z.object({ id: oid }),
  slug: z.object({ slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/i, 'Invalid product slug') }),
  commission: z.object({
    commissionPercent: z.coerce.number().min(0).max(100),
  }),
  bulkCommission: z.object({
    productIds: z.array(oid).max(200).optional(),
    category: z.enum(CATEGORIES).optional(),
    applyToAll: z.boolean().optional(),
    commissionPercent: z.coerce.number().min(0).max(100),
  }),
};

const SORTS = {
  new: { createdAt: -1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  popular: { sold: -1, numReviews: -1 },
  discount: { mrp: -1 },
};

function buildFilter(q, { admin = false } = {}) {
  const f = admin ? {} : { isActive: true };
  if (q.category) f.category = q.category;
  if (q.featured) f.isFeatured = q.featured === 'true';
  if (q.bestseller) f.isBestSeller = q.bestseller === 'true';
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    f.price = {};
    if (q.minPrice !== undefined) f.price.$gte = q.minPrice;
    if (q.maxPrice !== undefined) f.price.$lte = q.maxPrice;
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    f.$or = [{ name: rx }, { category: rx }, { tags: rx }, { material: rx }];
  }
  if (q.ids) {
    const ids = q.ids.split(',').filter((x) => /^[a-f\d]{24}$/i.test(x)).slice(0, 40);
    f._id = { $in: ids };
  }
  return f;
}

const listFor = (admin) =>
  asyncHandler(async (req, res) => {
    const q = req.query;
    const filter = buildFilter(q, { admin });
    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort(SORTS[q.sort])
        .skip((q.page - 1) * q.limit)
        .limit(q.limit),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, items, total, page: q.page, pages: Math.ceil(total / q.limit) });
  });

export const listProducts = listFor(false);
export const adminListProducts = listFor(true);

export const getProduct = asyncHandler(async (req, res) => {
  const p = await Product.findOne({ slug: req.params.slug, isActive: true });
  if (!p) throw new ApiError(404, 'Product not found');
  const related = await Product.find({ category: p.category, _id: { $ne: p._id }, isActive: true })
    .sort({ sold: -1, numReviews: -1 })
    .limit(8);
  if (related.length === 0) {
    if (p.tags?.length) {
      const byTag = await Product.find({ _id: { $ne: p._id }, isActive: true, tags: { $in: p.tags } })
        .sort({ sold: -1, numReviews: -1 })
        .limit(8);
      related.push(...byTag);
    }
    if (related.length < 4) {
      const exclude = [p._id, ...related.map((r) => r._id)];
      const byPrice = await Product.find({
        _id: { $nin: exclude },
        isActive: true,
        price: { $gte: Math.round(p.price * 0.7), $lte: Math.round(p.price * 1.3) },
      })
        .sort({ sold: -1, numReviews: -1 })
        .limit(8 - related.length);
      related.push(...byPrice);
    }
  }
  res.json({ success: true, product: p, related });
});

export const createProduct = asyncHandler(async (req, res) => {
  const p = await Product.create(req.body);
  // First real product wipes any temporary seeded placeholder products
  const removed = await Product.deleteMany({ isTemp: true });
  if (Number(p.commissionPercent || 0) > 0) {
    await recordAudit(req, {
      entityType: 'product_commission',
      entityId: p._id,
      action: 'create',
      changes: { name: p.name, before: 0, after: p.commissionPercent },
    });
  }
  res.status(201).json({ success: true, product: p, tempRemoved: removed.deletedCount });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  const beforePct = Number(p.commissionPercent || 0);
  Object.assign(p, req.body);
  await p.save();
  const afterPct = Number(p.commissionPercent || 0);
  if (req.body.commissionPercent !== undefined && beforePct !== afterPct) {
    await recordAudit(req, {
      entityType: 'product_commission',
      entityId: p._id,
      action: 'update',
      changes: { name: p.name, before: beforePct, after: afterPct },
    });
  }
  res.json({ success: true, product: p });
});

export const updateProductCommission = asyncHandler(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  const before = Number(p.commissionPercent || 0);
  const after = round2(req.body.commissionPercent);
  p.commissionPercent = after;
  await p.save();
  if (before !== after) {
    await recordAudit(req, {
      entityType: 'product_commission',
      entityId: p._id,
      action: 'update',
      changes: { name: p.name, before, after },
    });
  }
  res.json({ success: true, product: p });
});

export const bulkUpdateProductCommissions = asyncHandler(async (req, res) => {
  const { productIds, category, applyToAll, commissionPercent } = req.body;
  const after = round2(commissionPercent);
  let filter;
  if (productIds?.length) {
    filter = { _id: { $in: productIds } };
  } else if (applyToAll) {
    filter = category ? { category } : {};
  } else {
    throw new ApiError(400, 'Select at least one product or choose Apply to All');
  }

  const beforeDocs = await Product.find(filter).select('_id name commissionPercent');
  if (!beforeDocs.length) throw new ApiError(404, 'No matching products found');

  await Product.updateMany(filter, { $set: { commissionPercent: after } });
  const changed = beforeDocs.filter((d) => Number(d.commissionPercent || 0) !== after);
  if (changed.length) {
    await recordAudit(req, {
      entityType: 'product_commission',
      entityId: 'bulk',
      action: 'bulk_update',
      changes: {
        commissionPercent: after,
        updatedCount: changed.length,
        products: changed.slice(0, 50).map((d) => ({
          id: String(d._id),
          name: d.name,
          before: Number(d.commissionPercent || 0),
          after,
        })),
      },
    });
  }

  res.json({ success: true, updatedCount: beforeDocs.length, commissionPercent: after });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const p = await Product.findByIdAndDelete(req.params.id);
  if (!p) throw new ApiError(404, 'Product not found');
  res.json({ success: true });
});
