# Glamarc — Jewellery E-Commerce Platform

> **Shine in Your Own Way** · *Timeless Jewellery • Endless Elegance*  
> Full-stack React 19 (Vite 8) + Node.js / Express 4 + MongoDB (Mongoose 9) + Razorpay storefront & admin dashboard.

---

## 1. Quick Start (Local Development)

### Prerequisites
- **Node.js 20+** (`node -v`)
- **MongoDB 7+** locally on `127.0.0.1:27017`, via Docker (`docker compose up -d mongo`), or a free MongoDB Atlas URI.

### Option A — One-Command Launcher
```bash
npm start
# Or on Windows: double-click START-GLAMARC.bat
# Or on macOS/Linux: ./START-GLAMARC.sh
```
On first run, `scripts/start.mjs`:
1. Generates `server/.env` with cryptographically random `JWT_SECRET`, `JWT_REFRESH_SECRET`, a random `ADMIN_PASSWORD` (printed once in the terminal), and `PAYMENT_MOCK=true`.
2. Installs `server` and `client` dependencies if missing.
3. Seeds sample products + coupons (`GLAM10`, `WELCOME100`) + the admin user.
4. Starts the Express API (`http://localhost:5000`) and Vite storefront (`http://localhost:5173`).

### Option B — Manual Start
```bash
# 1. Start MongoDB (if using Docker)
docker compose up -d mongo

# 2. Backend API
cd server
cp .env.example .env   # set strong JWT_SECRET (32+ chars) & ADMIN_PASSWORD (10+ chars)
npm install
npm run seed           # creates admin + 9 products + GLAM10 & WELCOME100 coupons
npm run dev            # http://localhost:5000

# 3. Frontend Storefront (new terminal)
cd client
npm install
npm run dev            # http://localhost:5173 (proxies /api and /uploads to :5000)
```

---

## 2. Environment Variables

### `server/.env` (see [server/.env.example](server/.env.example))
| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | `development`, `test`, or `production` |
| `PORT` | No | `5000` | Express HTTP port |
| `MONGO_URI` | Yes | `mongodb://127.0.0.1:27017/glamarc` | MongoDB connection URI |
| `JWT_SECRET` | **Yes** | — | Access JWT signing secret (**min 32 random chars**; fails fast on boot if weak) |
| `JWT_REFRESH_SECRET` | Recommended | HMAC-derived from `JWT_SECRET` | Refresh cookie signing secret (use a distinct 48-byte hex secret in prod) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Short-lived access cookie lifetime |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Rotating `httpOnly` refresh cookie lifetime |
| `COOKIE_SECURE` | **Prod: `true`** | `false` (dev) / `true` (prod) | Marks auth cookies `Secure` (HTTPS only) |
| `COOKIE_SAMESITE` | No | `lax` | `lax`, `strict`, or `none` (requires `COOKIE_SECURE=true`) |
| `FORCE_HTTPS` | No | `false` (dev) / `true` (prod) | Redirects HTTP → HTTPS behind reverse proxies |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Comma-separated CORS allow-list (no `*` in prod) |
| `SERVER_URL` | No | `http://localhost:5000` | Public API origin |
| `SERVE_CLIENT` | No | `false` | `true` serves built `client/dist` from Express (single-host deploy) |
| `RAZORPAY_KEY_ID` | **Prod: Yes** | — | Razorpay API Key ID |
| `RAZORPAY_KEY_SECRET` | **Prod: Yes** | — | Razorpay API Key Secret (server-only, never exposed to client) |
| `RAZORPAY_WEBHOOK_SECRET` | **Prod: Yes** | — | Secret configured on Razorpay `/api/payments/webhook` |
| `PAYMENT_MOCK` | No | `false` | Simulates online checkout locally without Razorpay keys (ignored in `production`) |
| `FREE_SHIPPING_MIN` | No | `999` | Free-shipping order subtotal threshold (INR) |
| `SHIPPING_FEE` | No | `79` | Flat shipping fee below threshold (INR) |
| `COD_ENABLED` | No | `true` | Enables Cash on Delivery option |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Dev seed | `admin@glamarc.in` | Initial admin created by `npm run seed` (min 10 chars, non-placeholder) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Recommended | — | Stores uploaded original high-res product photos on Cloudinary (or set `CLOUDINARY_URL`); falls back to local `server/uploads` if empty |
| `CLOUDINARY_FOLDER` | No | `glamarc/products` | Cloudinary folder for original product images |
| `SENTRY_DSN` | Optional | — | Forwards unhandled 5xx errors to Sentry |

### `client/.env` (see [client/.env.example](client/.env.example))
- `VITE_API_URL`: Leave empty in dev (Vite proxy) and in single-host deployments (`SERVE_CLIENT=true`). Set to `https://api.yourdomain.com` only if hosting frontend and API on separate origins.

---

## 3. Available Scripts

| Location | Command | Description |
|---|---|---|
| Root | `npm start` | One-command setup, DB seed & dev launcher |
| Root | `node scripts/scan-secrets.mjs` | Scan git-tracked files for leaked secrets / API keys |
| `server/` | `npm run dev` | Start API with `node --watch` |
| `server/` | `npm start` | Start API in production mode |
| `server/` | `npm run seed` | Seed admin, sample products & coupons (dev only) |
| `server/` | `npm test` | Run unit, full MongoDB integration & OWASP attack simulation tests |
| `client/` | `npm run dev` | Start Vite dev server on `:5173` |
| `client/` | `npm run build` | Build code-split production SPA into `client/dist` |

---

## 4. Architecture & Documentation

- **[SECURITY.md](SECURITY.md)** — OWASP Top 10 controls, pre-launch checklist, and operational notes.
- **[docs/Glamarc-Architecture.pdf](docs/Glamarc-Architecture.pdf)** — System architecture PDF.

---

## 5. Production Deployment & Database Backups

### Single-Container / Docker Deployment
```bash
# 1. Create server/.env with production values (NODE_ENV=production, COOKIE_SECURE=true, real JWT & Razorpay secrets)
# 2. Build and launch MongoDB + Glamarc container:
docker compose --profile prod up --build -d
```
- The multi-stage [Dockerfile](Dockerfile) builds `client/dist`, installs production-only server dependencies, runs as non-root `node`, serves hashed `/assets/*` with `immutable` 1-year cache headers, exposes `/sitemap.xml` and `/api/health`, and configures a container `HEALTHCHECK`.

### Database Backup Policy
- **MongoDB Atlas (Recommended):** Enable continuous cloud backups / daily automated snapshots with 7–30 day retention.
- **Self-Hosted / Docker MongoDB:** Schedule nightly `mongodump --uri="$MONGO_URI" --archive=/backups/glamarc-$(date +%F).gz --gzip` to encrypted off-host object storage (S3 / R2 / GCS) and test `mongorestore` quarterly.

### Font License Notice
`Runomic`, `Liberica`, `Beach Flower`, and `Whole Chomp` in `client/public/fonts/` carry personal-use licenses — acquire commercial licenses before public commercial launch.
