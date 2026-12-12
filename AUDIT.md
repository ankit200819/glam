# Glamarc — Full-Stack & Security Audit (`AUDIT.md`)

**Date:** 2026-12-12  
**Project:** Glamarc (`Shine in Your Own Way — Timeless Jewellery • Endless Elegance`)  
**Type:** Full-Stack Jewellery E-Commerce Storefront + Admin Dashboard  
**Stack:** React 19 (Vite 8, Framer Motion) + Node.js / Express 4 (ES Modules) + MongoDB (Mongoose 9) + Razorpay

---

## 1. System Architecture & Codebase Map

### Frontend (`client/`)
- **Entry & Shell:** `client/index.html`, `src/main.jsx`, `src/App.jsx`
- **State & Utilities:** `src/context/Store.jsx` (`ToastProvider`, `AuthProvider`, `ConfigProvider`, `CartProvider`), `src/lib/api.js` (Axios + CSRF header + Razorpay loader), `src/lib/sound.js` (Web Audio API synth)
- **Shared Components:** `src/components/Layout.jsx` (`Announce`, `Header`, `BottomNav`, `CartDrawer`, `Footer`), `src/components/Common.jsx` (`Icon`, `Spark`, `ScrollBar`, `Reveal`, `SectionTitle`, `Petals`, `SparkleCursor`, `Stars`, `Modal`), `src/components/Intro.jsx`, `src/components/ProductCard.jsx` (`ProductCard`, `Rail`, `Skeletons`)
- **Storefront Routes:**
  - `/` (`pages/Home.jsx`) — Hero slider, 6-category bar, promo banner, Best Sellers carousel, New Arrivals rail, Glossy Pendants hero, Hampers hero + grid, Glam Stories auto-scroll band, 4-USP strip, Follow Us on Instagram marquee
  - `/shop` (`pages/Shop.jsx`) — Product listing, search, slide-out Filter drawer (category, min/max price, sort), pagination
  - `/product/:slug` (`pages/ProductPage.jsx`) — PDP with pointer zoom, multi-image thumbnails, stock status, qty selector, Add to Cart, Buy Now, Wishlist, related items
  - `/cart` (`pages/Checkout.jsx` → `CartPage`) — Bag editor, live server quote + coupon preview
  - `/checkout` (`pages/Checkout.jsx` → `Checkout`, auth-protected) — Saved/new addresses, Razorpay online / COD / dev mock checkout
  - `/order/:id` (`pages/Checkout.jsx` → `OrderPage`, auth-protected) — Order confirmation & 4-stage tracking stepper
  - `/login`, `/register` (`pages/Auth.jsx`) — Authentication forms
  - `/account` (`pages/Account.jsx`, auth-protected) — Profile, Change Password, My Orders (with cancel), Wishlist, Saved Addresses
  - `/blog` (`pages/Static.jsx` → `Blog`) — The Glam Journal
  - `/page/:slug` (`pages/Static.jsx` → `StaticPage`) — `about`, `contact`, `shipping-policy`, `return-policy`, `privacy-policy`, `terms`, `faqs`
  - `*` (`pages/Static.jsx` → `NotFound`) — Custom 404
- **Admin Dashboard (`/admin/*`, lazy-loaded, admin-role protected):**
  - `pages/admin/Admin.jsx` — Overview stats & 7-day chart, Products CRUD + image upload, Orders status + tracking note, Coupons CRUD, Customers active toggle, Glam Club subscribers

### Backend (`server/`)
- **Entry & App:** `src/server.js`, `src/app.js`, `src/config/env.js`, `src/config/db.js`
- **Middleware:** `src/middleware/security.js` (JWT cookie auth, RBAC, `X-Requested-With` CSRF guard), `src/middleware/common.js` (Zod validator, Multer disk upload, 404 & centralized error handler)
- **Database Models (`Mongoose`):**
  - `User` (`models/User.js`) — `name`, `email` (unique), `phone`, `password` (bcrypt cost 12), `role` (`user`/`admin`), `addresses[]`, `wishlist[]`, `loginAttempts`, `lockUntil`, `passwordChangedAt`, `isActive`
  - `Product` (`models/Product.js`) — `name`, `slug` (unique), `description`, `category`, `price`, `mrp`, `images[]`, `stock`, `rating`, `numReviews`, `badge`, `tags[]`, `material`, `isFeatured`, `isBestSeller`, `isActive`, `sold` + text index
  - `Order` (`models/Order.js`) — `orderNo` (unique), `user`, `items[]`, `shippingAddress`, `itemsPrice`, `discount`, `couponCode`, `shippingPrice`, `totalPrice`, `paymentMethod`, `payment` (`status`, `razorpayOrderId`, `razorpayPaymentId`, `paidAt`), `status`, `stockRestored`, `trackingNote`, `deliveredAt`
  - `Coupon`, `Cart`, `Newsletter` (`models/Misc.js`)
- **API Endpoints (`/api/*`):**
  - System: `GET /api/health`
  - Auth & Profile: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/password`
  - Addresses / Wishlist / Cart: `POST|PUT|DELETE /api/auth/addresses(/:id)`, `GET /api/wishlist`, `POST /api/wishlist/:productId`, `GET|PUT /api/cart`
  - Catalogue: `GET /api/products`, `GET /api/products/:slug`
  - Checkout & Payments: `GET /api/payments/config`, `POST /api/orders/quote`, `POST /api/orders`, `GET /api/orders/mine`, `GET /api/orders/:id`, `PUT /api/orders/:id/cancel`, `POST /api/payments/verify`, `POST /api/payments/mock-pay`, `POST /api/payments/webhook` (raw body HMAC)
  - Marketing: `POST /api/newsletter`
  - Admin (`/api/admin/*`): `GET /stats`, `GET|POST|PUT|DELETE /products(/:id)`, `POST /upload`, `GET /orders`, `PUT /orders/:id/status`, `GET /users`, `PUT /users/:id/active`, `GET|POST|PUT|DELETE /coupons(/:id)`, `GET /subscribers`
- **Third-Party Integrations:** Razorpay (`razorpay` Node SDK + Checkout.js client loader + HMAC-SHA256 webhook).

---

## 2. Audit Findings

### A. Secrets & Credential Hygiene
1. **[HIGH] Hardcoded fallback dev admin password in git-tracked launcher (`scripts/start.mjs` & `README.md`):**
   - `scripts/start.mjs` writes `ADMIN_PASSWORD=Glamarc@Admin2026` into `server/.env`, and this literal string appears in git history (`6ef0457`).
   - *Fix:* Generate a cryptographically random admin password on initial `.env` generation in `scripts/start.mjs` (never hardcode a static credential in source), and block `seed.js` from running in `NODE_ENV=production` or using known weak/default passwords.
2. **[MEDIUM] Static `'mock-secret'` fallback in `order.controller.js` (`verifyPayment` / `mockPay`):**
   - Line 211 falls back to `'mock-secret'` whenever `env.RAZORPAY_KEY_SECRET` is empty, rather than strictly gating on `env.PAYMENT_MOCK && !env.isProd && !razorpayConfigured()` with an ephemeral per-process random secret.
3. **[INFO] Git History Scan Result:**
   - Scanned entire git commit history (`6ef0457..5fba93e`). Zero live Razorpay keys, zero `JWT_SECRET` values, and zero MongoDB Atlas URIs were committed. `.env` is properly ignored by `.gitignore`.

### B. Security Risks (OWASP Top 10)
1. **[HIGH] Long-lived single JWT (7d) with no Refresh Token Rotation or Logout Revocation:**
   - `glamarc_token` is valid for 7 days (`JWT_EXPIRES_IN=7d`) and `POST /api/auth/logout` only clears the browser cookie without server-side revocation.
   - *Fix:* Issue short-lived Access Tokens (`15m`) + `httpOnly`, `Secure`, `SameSite` Refresh Token cookies (`7d`) backed by a server-side `tokenVersion` + SHA-256 `refreshTokenHash` on `User`, with silent rotation + `POST /api/auth/refresh` and immediate server-side invalidation on logout and password change.
2. **[HIGH] Uploaded Image Validation Relies Only on Client `Content-Type` Header (`middleware/common.js`):**
   - Multer `fileFilter` checks `file.mimetype`, which is spoofable (`Content-Type: image/png` on an HTML/SVG/JS payload).
   - *Fix:* Verify actual file magic bytes (`JPEG: FF D8 FF`, `PNG: 89 50 4E 47 0D 0A 1A 0A`, `WEBP: RIFF....WEBP`) before accepting uploads; unlink invalid files immediately and serve `/uploads` with `Content-Security-Policy: default-src 'none'; img-src 'self'`.
3. **[MEDIUM] Missing Parameter & Body Schemas on Multiple Routes:**
   - Missing 24-hex ObjectId validation on `:id` / `:productId` params in `addresses/:id`, `wishlist/:productId`, `orders/:id`, `orders/:id/cancel`, `admin/orders/:id/status`, `admin/users/:id/active`, `admin/coupons/:id`.
   - `toggleWishlist` does not verify that `productId` belongs to an existing active `Product`.
   - `mockPay` (`POST /api/payments/mock-pay`) and `setUserActive` (`PUT /api/admin/users/:id/active`) lack Zod body validation.
4. **[MEDIUM] Security Headers, HTTPS Redirect & Structured Redacting Logger:**
   - Missing `Permissions-Policy`, explicit `Referrer-Policy: strict-origin-when-cross-origin`, CSP `frame-ancestors 'none'` / `object-src 'none'` / `base-uri 'self'`, and production HTTP→HTTPS redirect middleware.
   - `console.error('[ERROR]', err)` dumps raw objects; needs structured JSON logging with secret/PII redaction and optional `SENTRY_DSN` hook.
   - `express-rate-limit` default import emits `[WRN_ERL_DEPRECATED_DEFAULT_EXPORT]` on Node 25 — switch to named import `{ rateLimit }`.
5. **[LOW] Missing Secret-Scanning Pre-Commit Hook & CI Security Pipeline:**
   - No pre-commit secret scanner or GitHub Actions CI pipeline for secret scanning, `npm audit`, tests, and build verification.
   - Dependency audit (`npm audit` in `server` and `client`): **0 vulnerabilities** currently.

### C. Missing Backend & Storefront Features
1. **[MEDIUM] Contact Us Page Has No Working Form or API (`/page/contact`):**
   - Displays static text only (`+91 00000 00000`). Needs `ContactMessage` model, rate-limited `POST /api/contact`, Admin Messages tab (`GET /api/admin/messages`, `PUT /api/admin/messages/:id`), and an interactive Contact Form on `/page/contact`.
2. **[MEDIUM] Blog Cards Do Not Open Full Articles (`/blog`):**
   - All 3 Glam Journal cards link to `/shop` instead of readable editorial posts (`/blog/:slug`).
3. **[LOW] Deep Health & Dynamic Sitemap:**
   - `/api/health` does not report database connectivity state; no `/sitemap.xml` or `/robots.txt` for search engines.

### D. Frontend UX, Accessibility, SEO & Performance
1. **[MEDIUM] Single Monolithic Client Bundle (585.7 kB JS):**
   - Only `Admin` is lazy-loaded. Route-level code splitting (`React.lazy`) for `Shop`, `ProductPage`, `Checkout`, `Auth`, `Account`, and `Static` will cut initial bundle size significantly.
2. **[MEDIUM] Missing SEO & Social Metadata:**
   - Missing Open Graph (`og:*`), Twitter Card tags, canonical URL, JSON-LD `JewelryStore` structured data, dynamic per-route `document.title`, `robots.txt`, and `sitemap.xml`.
3. **[LOW] Accessibility, Cookie Notice & Error Resilience:**
   - Missing keyboard "Skip to main content" link (`#main-content`), missing descriptive `alt` text on several cart/order/PDP/admin thumbnails, no React `ErrorBoundary` (500 page fallback), and no Cookie Notice banner.
4. **[LOW] Static Asset Caching Headers (`app.js`):**
   - When `SERVE_CLIENT=true`, hashed Vite `/assets/*` should set `Cache-Control: public, max-age=31536000, immutable` while HTML responses set `no-cache`.
5. **[LOW] Dead Code / Unused Assets:**
   - `client/public/images/promo-editorial.webp` is unreferenced dead weight (~unused image file).
   - `Newsletter` and `TrustBar` components in `client/src/components/Common.jsx` are no longer imported anywhere.
   - `server/tests/logic.test.js` takes ~24s to exit because keep-alive sockets are not closed via `server.closeAllConnections()`.

---

## 3. Ordered Execution Checklist

- [x] **Phase 1 — Audit:** Map full codebase, scan git history & `npm audit`, document findings in `AUDIT.md`.
- [ ] **Phase 2 — Complete Backend:**
  - [ ] Add `ContactMessage` model + `POST /api/contact` + Admin messages endpoints.
  - [ ] Add structured redacting logger (`utils/logger.js`) + optional `SENTRY_DSN` error hook.
  - [ ] Upgrade `GET /api/health` with DB status & uptime, and add dynamic `GET /sitemap.xml`.
  - [ ] Guard `seed.js` against accidental production runs and weak passwords; add `API.md`.
- [ ] **Phase 3 — Security Hardening:**
  - [ ] Replace static password in `scripts/start.mjs` with random generation; replace `'mock-secret'` with ephemeral per-process secret gated strictly on dev mock mode.
  - [ ] Upgrade auth to short-lived Access JWT (`15m`) + rotating `httpOnly` Refresh Cookie (`7d`) with server-side `refreshTokenHash` & revocation on logout/password change.
  - [ ] Add magic-byte verification on image uploads + strict `/uploads` CSP & `nosniff` headers.
  - [ ] Add Zod param/body validation on every route + active-product check on wishlist toggle.
  - [ ] Harden Helmet CSP (`frame-ancestors`, `object-src`, `base-uri`), `Permissions-Policy`, `Referrer-Policy`, prod HTTPS redirect, named `{ rateLimit }` imports.
  - [ ] Add `scripts/scan-secrets.mjs` + `.git/hooks/pre-commit`.
- [ ] **Phase 4 — Frontend & Brand Quality:**
  - [ ] Add interactive Contact Form on `/page/contact`, full Blog article reader (`/blog/:slug`), and Admin Messages tab.
  - [ ] Add ErrorBoundary (500 fallback), Cookie Notice, skip-to-content link, thumbnail `alt` texts, dynamic `document.title`.
  - [ ] Add Open Graph, Twitter Card, JSON-LD `JewelryStore` schema, `robots.txt`, and route-level `React.lazy` code splitting; remove dead assets/code.
- [ ] **Phase 5 — Automated Testing & Security Verification:**
  - [ ] Unit tests + full integration tests (`mongodb-memory-server`) for every API endpoint (200/201, 400, 401, 403, 404, 409).
  - [ ] Automated OWASP attack simulation tests (NoSQLi, XSS, CSRF, IDOR, auth lockout, rate limit, spoofed upload magic bytes, oversized body, tampered JWT).
  - [ ] E2E storefront & build verification with zero errors and zero warnings.
- [ ] **Phase 6 — Production Readiness:**
  - [ ] Multi-stage `Dockerfile` + hardened `docker-compose.yml` + `.github/workflows/ci.yml`.
  - [ ] Update `README.md`, `PROGRESS.md`, and write `SECURITY.md`.
