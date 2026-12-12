import { Router } from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { protect, optionalAuth, adminOnly } from '../middleware/security.js';
import { validate, upload, verifyUploadedImages, oidParam } from '../middleware/common.js';
import * as auth from '../controllers/auth.controller.js';
import * as prod from '../controllers/product.controller.js';
import * as ord from '../controllers/order.controller.js';
import * as adm from '../controllers/admin.controller.js';

const r = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
});
const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests' },
});
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions. Please try again later.' },
});

r.get('/health', (_req, res) =>
  res.json({
    success: true,
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptime: Math.floor(process.uptime()),
    time: new Date().toISOString(),
  })
);

// ---------- AUTH ----------
r.post('/auth/register', authLimiter, validate(auth.schemas.register), auth.register);
r.post('/auth/login', authLimiter, validate(auth.schemas.login), auth.login);
r.post('/auth/refresh', authLimiter, auth.refresh);
r.post('/auth/logout', auth.logout);
r.get('/auth/me', optionalAuth, (req, res) => res.json({ success: true, user: req.user || null }));
r.put('/auth/profile', protect, validate(auth.schemas.profile), auth.updateProfile);
r.put('/auth/password', protect, authLimiter, validate(auth.schemas.changePassword), auth.changePassword);

r.post('/auth/addresses', protect, validate(auth.schemas.address), auth.addAddress);
r.put('/auth/addresses/:id', protect, validate(oidParam(), 'params'), validate(auth.schemas.address.partial()), auth.updateAddress);
r.delete('/auth/addresses/:id', protect, validate(oidParam(), 'params'), auth.deleteAddress);

r.get('/wishlist', protect, auth.getWishlist);
r.post('/wishlist/:productId', protect, validate(oidParam('productId'), 'params'), auth.toggleWishlist);

r.get('/cart', protect, auth.getCart);
r.put('/cart', protect, validate(auth.cartSchema), auth.saveCart);

// ---------- PRODUCTS (public) ----------
r.get('/products', validate(prod.schemas.list, 'query'), prod.listProducts);
r.get('/products/:slug', validate(prod.schemas.slug, 'params'), prod.getProduct);

// ---------- CHECKOUT / ORDERS ----------
r.get('/payments/config', ord.paymentConfig);
r.post('/orders/quote', validate(ord.schemas.quote), ord.quote);
r.post('/orders', protect, orderLimiter, validate(ord.schemas.create), ord.createOrder);
r.get('/orders/mine', protect, ord.myOrders);
r.get('/orders/:id', protect, validate(oidParam(), 'params'), ord.getOrder);
r.put('/orders/:id/cancel', protect, validate(oidParam(), 'params'), ord.cancelOrder);
r.post('/payments/verify', protect, orderLimiter, validate(ord.schemas.verify), ord.verifyPayment);
r.post('/payments/mock-pay', protect, orderLimiter, validate(ord.schemas.mockPay), ord.mockPay);

// ---------- CONTACT & NEWSLETTER ----------
r.post('/newsletter', contactLimiter, validate(adm.subscribeSchema), adm.subscribe);
r.post('/contact', contactLimiter, validate(adm.contactSchema), adm.submitContact);

// ---------- ADMIN ----------
const a = Router();
a.use(protect, adminOnly);
a.get('/stats', adm.stats);
a.get('/products', validate(prod.schemas.list, 'query'), prod.adminListProducts);
a.post('/products', validate(prod.schemas.body), prod.createProduct);
a.put('/products/:id', validate(prod.schemas.id, 'params'), validate(prod.schemas.body.partial()), prod.updateProduct);
a.delete('/products/:id', validate(prod.schemas.id, 'params'), prod.deleteProduct);
a.post('/upload', upload.array('images', 6), verifyUploadedImages, adm.uploadImages);
a.get('/orders', ord.adminListOrders);
a.put('/orders/:id/status', validate(oidParam(), 'params'), validate(ord.schemas.status), ord.adminUpdateStatus);
a.get('/users', adm.listUsers);
a.put('/users/:id/active', validate(oidParam(), 'params'), validate(adm.userActiveSchema), adm.setUserActive);
a.get('/coupons', adm.listCoupons);
a.post('/coupons', validate(adm.couponSchema), adm.createCoupon);
a.put('/coupons/:id', validate(oidParam(), 'params'), validate(adm.couponSchema.partial()), adm.updateCoupon);
a.delete('/coupons/:id', validate(oidParam(), 'params'), adm.deleteCoupon);
a.get('/subscribers', adm.listSubscribers);
a.get('/messages', adm.listMessages);
a.put('/messages/:id', validate(oidParam(), 'params'), validate(adm.messageStatusSchema), adm.updateMessageStatus);
r.use('/admin', a);

export default r;
