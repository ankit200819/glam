# Glamarc - Jewellery Store (React + Node + MongoDB + Razorpay)

## EASIEST START (Windows / Mac / Linux)
1. Install Node.js 18+ and MongoDB (or `docker compose up -d` for MongoDB only).
2. Windows: double-click `START-GLAMARC.bat`  |  Mac/Linux: `./START-GLAMARC.sh`  |  or `npm start`
3. Open http://localhost:5173  (admin: http://localhost:5173/admin, login admin@glamarc.in / Glamarc@Admin2026)

The launcher creates `server/.env` (mock payments ON), installs, seeds sample products and starts everything.
For real Razorpay: put your keys in `server/.env`, set `PAYMENT_MOCK=false`.

## Manual start
```bash
# 1) Database: install MongoDB locally OR create a free Atlas cluster and use its URI.

# 2) Server
cd server
cp .env.example .env        # fill JWT_SECRET, MONGO_URI, ADMIN_PASSWORD, Razorpay keys
npm install
npm run seed                # creates admin + 9 sample products + coupons GLAM10, WELCOME100
npm run dev                 # http://localhost:5000

# 3) Client (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173  (proxies /api to :5000)
```
Admin login: ADMIN_EMAIL / ADMIN_PASSWORD from `server/.env` -> open /admin.

No Razorpay keys yet? Set `PAYMENT_MOCK=true` in `server/.env` (dev only) to simulate online payment.
Run server tests (no DB needed): `cd server && npm test`.

## Production
`cd client && npm run build`, then set `NODE_ENV=production`, `SERVE_CLIENT=true`, `COOKIE_SECURE=true` and run `node src/server.js` behind HTTPS.
Add the Razorpay webhook: `https://YOUR-DOMAIN/api/payments/webhook` (events: payment.captured, payment.failed, order.paid) using the same secret as `RAZORPAY_WEBHOOK_SECRET`.

See docs/Glamarc-Architecture.pdf for architecture, API list and security notes.

## FONT LICENSE WARNING
Runomic, Liberica, Beach Flower and Whole Chomp came with *personal use* licenses. Buy/obtain commercial licenses before running a public store.
Fonts are in client/public/fonts. Images in client/public/products and /images are cropped from your design mockups as placeholders: replace with real photos (Admin -> Products -> upload).
