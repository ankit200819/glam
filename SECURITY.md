# Glamarc Security Architecture & Launch Checklist (`SECURITY.md`)

## 1. Security Controls Implemented (OWASP Top 10 Coverage)

### A01 — Broken Access Control & IDOR
- **Strict Role-Based Access Control (`adminOnly`):** Every `/api/admin/*` route requires a valid authenticated session with `role === "admin"`. Role is never accepted from client registration or profile payloads (`role` forced to `'user'` + Zod strips unknown fields).
- **Ownership Enforcement (Zero IDOR):** `GET /api/orders/:id`, `PUT /api/orders/:id/cancel`, `POST /api/payments/verify`, `POST /api/payments/mock-pay`, `PUT|DELETE /api/auth/addresses/:id`, `GET|PUT /api/cart`, and `GET|POST /api/wishlist` scope queries strictly to `user: req.user._id` (admins may view orders via `GET /api/orders/:id` or `/api/admin/orders`).
- **Immediate Deactivation Enforcement:** Disabling a user via `PUT /api/admin/users/:id/active` increments `tokenVersion` and unsets `refreshTokenHash`, immediately invalidating all active access and refresh cookies.

### A02 — Cryptographic Failures & Secrets Hygiene
- **Password Hashing:** `bcryptjs` with cost factor `12`. Sensitive fields (`password`, `refreshTokenHash`, `tokenVersion`, `loginAttempts`, `lockUntil`, `passwordChangedAt`) are excluded from Mongoose queries (`select: false`) and stripped in `toJSON()`.
- **Timing-Safe Signature Verification:** Razorpay payment verification and raw-body webhooks use `HMAC-SHA256` compared via `crypto.timingSafeEqual` (`safeEqual`).
- **Ephemeral Dev Mock Secret:** Local mock payment mode (`PAYMENT_MOCK=true`) generates a random 256-bit secret per process in memory and is forcibly disabled whenever `NODE_ENV=production` or real Razorpay keys are configured.
- **Secret Scanning:** `scripts/scan-secrets.mjs` runs automatically on every `git commit` (`.git/hooks/pre-commit`) and in GitHub Actions CI (`.github/workflows/ci.yml`).

### A03 — Injection & Input Validation (XSS / NoSQLi / ReDoS)
- **Zod Schema Validation on Every Route:** Request bodies, query strings, and URL parameters (`:id`, `:productId`, `:slug`) are validated and unknown properties stripped before reaching controllers.
- **NoSQL Operator Sanitization:** `express-mongo-sanitize` strips `$` and `.` keys across `req.body`, `req.query`, and `req.params`; regex searches escape all special metacharacters via `escapeRegex`.
- **XSS Mitigation:** React escapes output by default; server strips HTML angle brackets on free-text contact fields; strict Content-Security-Policy blocks inline script execution and unauthorized script origins.

### A04 — Insecure Design & Payment Integrity
- **Server-Authoritative Pricing & Atomic Stock Reservation:** Client-sent prices are never accepted. Order totals, coupon eligibility/caps, and shipping fees are calculated exclusively from MongoDB prices. Stock is decremented atomically (`{ _id, stock: { $gte: qty } }`) with rollback on failure and 30-minute automatic release of abandoned online checkouts.
- **Magic-Byte File Upload Verification:** `/api/admin/upload` validates file size (`≤ 3 MB`, max 6 files), MIME whitelist (`JPEG`, `PNG`, `WEBP`), random 96-bit hex filenames, AND inspects the first 12 bytes on disk for genuine `JPEG` (`FF D8 FF`), `PNG` (`89 50 4E 47 0D 0A 1A 0A`), or `WEBP` (`RIFF....WEBP`) magic bytes — unlinking spoofed payloads immediately. `/uploads` is stored outside `client/` and served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; img-src 'self'`.

### A05 — Security Misconfiguration & Headers
- **Helmet + Custom Headers:**
  - `Content-Security-Policy`: `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `script-src 'self' https://checkout.razorpay.com`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), usb=(), payment=(self "https://checkout.razorpay.com")`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (in production)
  - `X-Powered-By` disabled; HTTP→HTTPS 301 redirect enabled when `FORCE_HTTPS=true`.
- **Strict CORS & CSRF Guard:** Allow-listed origins only (`CLIENT_URL`, wildcard forbidden in production); all state-changing API requests require `X-Requested-With: XMLHttpRequest` (exempting only the HMAC-authenticated Razorpay webhook).
- **Payload Caps & Parameter Pollution:** JSON body capped at `20kb` (`100kb` raw webhook); `hpp()` prevents HTTP parameter pollution.

### A06 — Vulnerable & Outdated Components
- Lockfiles committed in both `server/` and `client/`; `npm audit` reports **0 vulnerabilities** across both packages and is enforced in CI.

### A07 — Identification & Authentication Failures
- **Rotating Dual-Cookie Architecture:**
  - `glamarc_token`: short-lived `15m` `httpOnly` Access JWT (`HS256`).
  - `glamarc_refresh`: `7d` `httpOnly` Refresh JWT (`HS256`, `path: /api`) signed with a distinct derived/configured `JWT_REFRESH_SECRET` and verified against a `SHA-256` hash stored on the `User` document.
- **Refresh Reuse Detection & Revocation:** Replaying an already-rotated refresh token invalidates `refreshTokenHash` and increments `tokenVersion`, immediately terminating all sessions for that account. Logout and password change perform immediate server-side revocation.
- **Brute-Force Protection:** Tiered rate limiters (`authLimiter`: 20 req / 15 min, `contactLimiter`: 10 req / hr, `orderLimiter`: 30 req / 10 min, global API: 600 req / 15 min) + per-account lockout for 15 minutes after 5 failed password attempts.

### A09 — Security Logging & Monitoring
- **Redacting Logger (`server/src/utils/logger.js`):** Structured JSON logs in production that automatically redact secrets/tokens/passwords/signatures and mask emails and 10-digit mobile numbers in error metadata. Optional `SENTRY_DSN` hook forwards 5xx errors without leaking stack traces to clients.

---

## 2. Pre-Launch Production Checklist

- [ ] Generate unique 96-hex secrets for `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in production env.
- [ ] Set `NODE_ENV=production`, `COOKIE_SECURE=true`, `FORCE_HTTPS=true`, `PAYMENT_MOCK=false`.
- [ ] Configure live Razorpay keys (`RAZORPAY_KEY_ID=rzp_live_...`, `RAZORPAY_KEY_SECRET=...`) and register webhook `https://YOUR-DOMAIN/api/payments/webhook` for `payment.captured`, `order.paid`, and `payment.failed`.
- [ ] Point `MONGO_URI` to a dedicated MongoDB Atlas cluster with IP allow-listing, TLS, automated daily snapshots, and PITR backups enabled.
- [ ] Change any local/seeded admin password immediately via **Account → Change Password** and use a unique 14+ character passphrase.
- [ ] Obtain commercial webfont licenses for `Runomic`, `Liberica`, `Beach Flower`, and `Whole Chomp` (or swap `--f-head` / `--f-fun` / `--f-chomp` in `global.css` to licensed fonts).
- [ ] Replace placeholder support phone number (`+91 00000 00000`) and have legal counsel review `/page/privacy-policy` and `/page/terms` for your registered business entity and GSTIN.

---

## 3. Remaining Risks & Operational Notes
- **Disk Uploads in Ephemeral Containers:** Uploaded product images live in `server/uploads` (persisted via Docker volume `uploads-data`). For multi-instance horizontal scaling on stateless PaaS (Render/Railway/Fly), mount a persistent volume or swap Multer storage to S3 / Cloudinary R2.
- **In-Memory Rate Limiter:** `express-rate-limit` uses an in-process store suitable for a single container/instance; attach `rate-limit-redis` if scaling horizontally across multiple API replicas.
