# Glamarc REST API Documentation (`API.md`)

Base URL: `/api` (e.g. `http://localhost:5000/api` in development, or `https://glamarc.in/api` in production).

## Security & Conventions
- **Content-Type:** `application/json` (except `POST /api/admin/upload` which uses `multipart/form-data`, and `POST /api/payments/webhook` which consumes raw JSON bytes).
- **CSRF Header (Required on all `POST`, `PUT`, `DELETE` requests except Razorpay webhook):**
  ```http
  X-Requested-With: XMLHttpRequest
  ```
- **Authentication Cookies (`httpOnly`, `SameSite`, `Secure` in prod):**
  - `glamarc_token` — short-lived Access JWT (`15m` default, `HS256`).
  - `glamarc_refresh` — rotating Refresh JWT (`7d` default, `HS256`, path `/api`), hashed (`SHA-256`) server-side in MongoDB. Automatically rotates when `glamarc_token` expires, or explicitly via `POST /api/auth/refresh`. Invalidated server-side on logout, password change, user deactivation, or token-reuse detection.
- **Standard Error Shape:**
  ```json
  {
    "success": false,
    "message": "Validation failed",
    "details": [{ "field": "email", "message": "Invalid email" }]
  }
  ```

---

## 1. System & SEO
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check (`{ success, status: "ok", db: "connected"\|"disconnected", uptime, time }`) |
| `GET` | `/sitemap.xml` | Public | Dynamic XML sitemap of storefront pages + all active product slugs |

---

## 2. Authentication, Profile, Addresses, Wishlist & Cart
| Method | Path | Auth | Body / Params | Status |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | `{ name, email, password, phone? }` | `201` `{ success, user }` + sets auth cookies |
| `POST` | `/api/auth/login` | Public (rate-limited, 5-fail lockout) | `{ email, password }` | `200` `{ success, user }` (`429` if locked) |
| `POST` | `/api/auth/refresh` | Refresh cookie | — | `200` `{ success, user }` + rotates cookies |
| `POST` | `/api/auth/logout` | Public / User | — | `200` revokes DB refresh session & clears cookies |
| `GET` | `/api/auth/me` | Optional | — | `200` `{ success, user: User \| null }` |
| `PUT` | `/api/auth/profile` | User | `{ name?, phone? }` | `200` `{ success, user }` |
| `PUT` | `/api/auth/password` | User (rate-limited) | `{ currentPassword, newPassword }` | `200` invalidates old tokens & rotates cookies |
| `POST` | `/api/auth/addresses` | User | `{ label?, name, phone, line1, line2?, city, state, pincode, isDefault? }` | `201` `{ success, user }` (max 8) |
| `PUT` | `/api/auth/addresses/:id` | User | Partial address fields | `200` `{ success, user }` |
| `DELETE` | `/api/auth/addresses/:id` | User | `:id` (24-hex ObjectId) | `200` `{ success, user }` |
| `GET` | `/api/wishlist` | User | — | `200` `{ success, wishlist: Product[] }` |
| `POST` | `/api/wishlist/:productId` | User | `:productId` (verified active Product) | `200` `{ success, added, wishlist: string[] }` |
| `GET` | `/api/cart` | User | — | `200` `{ success, items: [{ product, qty }] }` |
| `PUT` | `/api/cart` | User | `{ items: [{ productId, qty }] }` | `200` `{ success: true }` |

---

## 3. Catalogue (Public)
| Method | Path | Query / Params | Description |
|---|---|---|---|
| `GET` | `/api/products` | `q`, `category` (`Rings`\|`Earrings`\|`Necklaces`\|`Bracelets`\|`Sunglasses`\|`Gifts`), `minPrice`, `maxPrice`, `sort` (`new`\|`popular`\|`price-asc`\|`price-desc`\|`discount`), `page`, `limit` (≤48), `featured`, `bestseller`, `ids` | Paginated active product list (`{ success, items, total, page, pages }`) |
| `GET` | `/api/products/:slug` | `:slug` (`[a-z0-9-]+`) | Single product + up to 4 related products (`{ success, product, related }`) |

---

## 4. Checkout, Orders & Razorpay Payments
| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| `GET` | `/api/payments/config` | Public | — | Public store rules (`keyId`, `razorpayEnabled`, `mock`, `codEnabled`, `freeShippingMin`, `shippingFee`) |
| `POST` | `/api/orders/quote` | Public | `{ items: [{ productId, qty }], couponCode? }` | Server-calculated subtotal, coupon discount, shipping, total |
| `POST` | `/api/orders` | User | `{ items, shippingAddress, couponCode?, paymentMethod: "razorpay"\|"cod" }` | Atomically reserves stock, computes total from DB prices, creates order (+ Razorpay order if online) |
| `GET` | `/api/orders/mine` | User | — | Current user's order history (latest 50) |
| `GET` | `/api/orders/:id` | User (owner) or Admin | — | Order detail (strict ownership check prevents IDOR) |
| `PUT` | `/api/orders/:id/cancel` | User (owner) | — | Cancels `pending`/`confirmed` order and restores stock |
| `POST` | `/api/payments/verify` | User (owner) | `{ orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }` | Timing-safe HMAC-SHA256 verification; idempotent |
| `POST` | `/api/payments/mock-pay` | User (dev-only) | `{ orderId }` | Only active when `PAYMENT_MOCK=true` and `NODE_ENV !== "production"` |
| `POST` | `/api/payments/webhook` | Razorpay HMAC | Raw JSON body + `X-Razorpay-Signature` | Verifies raw-body HMAC + exact paise amount; handles `payment.captured`, `order.paid`, `payment.failed` |

---

## 5. Contact & Newsletter
| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| `POST` | `/api/contact` | Public (10/hr limit) | `{ name, email, phone?, orderNo?, subject, message }` | Creates customer inquiry ticket (`201 { success, message, ticketId }`) |
| `POST` | `/api/newsletter` | Public (10/hr limit) | `{ email }` | Idempotent newsletter subscription |

---

## 6. Admin Endpoints (`/api/admin/*` — Requires `admin` Role)
| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/stats` | Revenue, paid orders, 7-day IST revenue series, status breakdown, low-stock items, recent orders, top sellers, unread contact messages |
| `GET` | `/api/admin/products` | List all products (including inactive) |
| `POST` | `/api/admin/products` | Create product |
| `PUT` | `/api/admin/products/:id` | Update product |
| `DELETE` | `/api/admin/products/:id` | Delete product |
| `POST` | `/api/admin/upload` | Upload up to 6 images (`JPG`/`PNG`/`WEBP`, ≤3 MB each, verified by file magic bytes) |
| `GET` | `/api/admin/orders` | Paginated orders with optional `?status=` filter |
| `PUT` | `/api/admin/orders/:id/status` | Update order status + `trackingNote`; restores stock if cancelled; marks COD paid on `delivered` |
| `GET` | `/api/admin/users` | Paginated customer list |
| `PUT` | `/api/admin/users/:id/active` | Enable/disable user (`{ isActive: boolean }`); revokes active tokens immediately when disabled |
| `GET\|POST` | `/api/admin/coupons` | List or create discount coupons |
| `PUT\|DELETE` | `/api/admin/coupons/:id` | Update or delete coupon |
| `GET` | `/api/admin/subscribers` | List newsletter subscribers |
| `GET` | `/api/admin/messages` | List customer contact inquiries (`?status=new\|read\|resolved`) |
| `PUT` | `/api/admin/messages/:id` | Update inquiry status (`{ status: "new"\|"read"\|"resolved" }`) |
