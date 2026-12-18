# Shopverse – Requirements Specification

Status: **APPROVED** – open questions Q1–Q15 were resolved by the product owner on 2026-11-18 (see §9). This revision supersedes the earlier DRAFT: auth switched to bearer JWT, cashback set to 10% credited on delivery, images specified as URLs, categories simplified to a product field, and the Store entity removed.

**Approved model alignment (2026-11-19):** the owner requested that rebuild models match the existing `Shopverse/backend/src/models/`. This supersedes the earlier persistence names, minor-unit storage and separate Address collection below. The domain, API fields, indexes and dependent tasks now use that original model contract. Bearer auth, delivered-order review eligibility, the 10% post-coupon cashback rule and required checkout idempotency remain rebuild requirements. The earlier owner-approved standalone MongoDB/no-transactions adjustment also remains in effect; cross-document atomicity is not claimed. Existing rebuild data and indexes require a separately approved migration; this change does not convert or delete them.

## 1. Overview

Shopverse is an e-commerce web application built as a MERN app (MongoDB, Express, React, Node.js) with the client built using Vite and Tailwind CSS. It has three roles:

- **Customer** – browses, searches, carts, orders, reviews, and earns/uses wallet cashback.
- **Merchant** – manages products in their own store and views/updates orders containing their products.
- **Admin** – a single platform administrator (seeded, not self-registered) who can list all accounts, ban/unban accounts for bad activity, and remove merchant accounts (delisting their products). A banned account cannot log in; a banned merchant's products are hidden from the storefront.

## 2. Scope

### 2.1 In scope (v1)

| Story | Area | Priority in v1 |
|---|---|---|
| US-1 | Registration, login, role-based redirect | Must (+ Should redirect). Forgot password: **deferred** (Could) |
| US-2 | Merchant product management (CRUD, images, categories) | Must + Should (images) + Could (categories, included because cheap) |
| US-3 | Browse, search, filter, sort | Must + Should (filter). Sort by price/rating/newest (popularity deferred, Q8) |
| US-4 | Cart (quantities, totals, persistence) | Must + Should (totals). Persistence across visits included |
| US-5 | Place order, address, payment method | Must + Should. Coupon application delegated to US-8 |
| US-6 | Order history and details, delivery status | Must + Should. Invoice download: **deferred** (Could) |
| US-7 | Reviews and ratings | Must + Should. Review images: **deferred** (Could) |
| US-8 | Discount coupons | Must (validation + rejection reasons). Product/category/first-time restrictions: **deferred** (Could) |
| US-9 | Cashback wallet | Must (credit, balance, reversal). Wallet as payment (Should) included. Rate tiers/promotions: **deferred** (Could) |

### 2.2 Out of scope (v1)

- Real payment gateway integration (card/UPI/net banking) — the placeholder `cod`/`wallet` flow was decided (Q2).
- Invoices/PDF generation (US-6 Could).
- Forgot-password / password reset email flow (US-1 Could).
- Review image uploads (US-7 Could).
- Coupon restrictions by product, category, or first-time customer (US-8 Could).
- Cashback rate variation by category, promotion, or loyalty tier (US-9 Could).
- Multi-store carts are **in scope** as of Q5: one cart may contain products from multiple merchants, settled as a single unsplit order with per-merchant line visibility.
- Shipping cost calculation, tax calculation, returns/refund workflow (cashback reversal on refund is in scope only as a hook; see AC-93).

### 2.3 Global requirements (from the brief, binding)

- All authentication and authorization enforced server-side.
- All business rules (stock, pricing, ownership, coupon, wallet) validated on the backend before persistence.
- Customers can only access/modify their own cart, orders, reviews, profile, wallet, and addresses.
- Merchants can only manage products (and orders containing those products) of their own store.
- Stock and prices returned by the API are real-time (no client-side caching of price/stock for checkout).
- Consistent error envelope and correct HTTP status codes on every endpoint.
- Catalog listing and checkout are paginated and indexed.
- Passwords, tokens, and payment details are never returned in API responses or written to logs.
- Responsive UI (mobile, tablet, desktop) using Tailwind breakpoints.

## 3. Domain Model (logical)

| Entity | Key fields |
|---|---|
| User | id, name, email (unique, lowercase), passwordHash, immutable role (`customer`\|`merchant`\|`admin`), status (`active`\|`banned`, default `active`), banReason, securityQuestion, securityAnswerHash, addresses[], createdAt, updatedAt |
| Embedded address | id, label, fullName, street, city, state, postalCode, type (`shipping`\|`billing`), isDefault, createdAt, updatedAt; owned through User.addresses |
| Product | id, immutable merchantId, name, description, price (major currency units, Number ≥ 0), stock (integer ≥ 0), category (required lowercase string), brand, imageUrl, isActive, averageRating (0–5), createdAt, updatedAt |
| Cart | immutable customerId (unique), items[{productId, quantity}], createdAt, updatedAt |
| Order | id, immutable customerId, items[{productId, merchantId, productName, imageUrl, unitPrice, quantity}], shippingAddress (snapshot), paymentMethod, couponCode, couponMerchantId, discountAmount, walletAmountApplied, cashbackAmount, cashbackCreditedAt (nullable Date), subtotal, total, status, placedAt, cancelledAt, createdAt, updatedAt |
| Coupon | id, immutable merchantId, code (unique, uppercase), discountType (`percentage`\|`fixed`), discountValue, minOrderValue, globalUsageLimit (nullable), perCustomerUsageLimit (nullable), globalUsageCount, startsAt (required), expiresAt (required), isActive, isVisible, createdAt, updatedAt |
| Review | id, productId, immutable customerId, rating (integer 1–5), comment, createdAt, updatedAt; unique on (productId, customerId) |
| WalletTransaction | id, immutable walletId, immutable type (`cashback_credit`\|`spend_debit`\|`reversal`\|`shortfall_adjustment`), immutable signed amount, immutable orderId (nullable), createdAt only |
| Wallet | immutable customerId (unique), balance (major currency units, ≥ 0), createdAt, updatedAt |
| SearchTerm | id, term (unique, trimmed, lowercase), count (≥ 0), lastSearchedAt, createdAt, updatedAt; anonymous aggregate only |
| IdempotencyKey | id, customerId, key, requestHash (64 hexadecimal characters), orderId, createdAt, updatedAt; unique on (customerId, key); retained rebuild-only extension |

There is no separate `Store`, `Category` or `Address` collection. A merchant account is the store; `category` is a lowercase product string. Reviews establish eligibility by querying delivered orders rather than persisting an orderId.

Money is stored and transmitted as **major currency units** using Number, like the original models (19.95 means 19.95, not 0.1995). API/service arithmetic uses cent-safe calculations and two-decimal results; cashback rounds down to two decimal places. Single currency remains backend-agnostic. No existing minor-unit records are automatically converted.

Shared schemas match the original field validators, defaults, references, immutability, timestamps, indexes and JSON secret/version-field removal. Unknown-field rejection and stricter API limits in §4 belong in request validation, not additional schema constraints. Connection-level `autoIndex:false`/`autoCreate:false` remain to prevent implicit database changes. SearchTerm is included for model parity; trending-search routes/UI are not implemented by this alignment.

## 4. Validation Rules

### 4.1 Common
- All request bodies are JSON (`Content-Type: application/json`); there are no file uploads (Q12).
- Unknown fields are rejected with `400`.
- IDs are validated as well-formed before lookup (invalid → `400`).
- Strings are trimmed; empty-after-trim is invalid for required fields.

### 4.2 Auth
- `name`: 2–80 characters.
- `email`: valid RFC-5322-style format, max 254 characters, normalized to lowercase; unique.
- `password`: 8–72 characters, must contain at least one letter and one digit (confirmed).
- `role`: self-registration is `customer` or `merchant` only. The single `admin` account is seeded at server start-up (credentials via `ADMIN_*` env vars, defaulting to the platform owner) and cannot be self-registered.
- Admin endpoints (`/api/admin/*`) require role `admin`; admins can list non-admin accounts, ban/unban them (`status`), and remove merchants. Banned accounts are refused at login (`403`); banning/removing a merchant deactivates their products.
- `securityQuestion` + `securityAnswer`: required at registration (Q3). The question is chosen from a fixed platform-provided list; the answer is hashed like a password. Persist the question in User.securityQuestion.
- Passwords hashed with a slow adaptive hash (bcrypt or argon2, cost configured via env).

### 4.3 Products
- `name`: 3–150 characters.
- `description`: 10–5000 characters.
- `price`: finite major-unit amount, `> 0`, `≤ 100,000.00`, at most two decimal places at the API boundary. The original model itself permits zero and has no upper cap.
- `stock`: integer, `0 ≤ stock ≤ 1,000,000`.
- `category`: required, free-text, lowercase string (2–50 characters after trim/lowercase). There is no governed category list; the merchant form may offer suggestions but they are not enforced (Q4). One category per product.
- Image: a single URL string supplied by the merchant (Q12); validated as `http(s)://…` format with a maximum length of 2048 characters. No file upload, size, or content-type validation applies. The UI shows fallback art if the URL fails to load.
- Optional metadata: `brand` and `imageUrl`, persisted without renaming.
- Delete is a **soft delete** (`isActive=false`) so historical orders remain valid. Inactive products are hidden from catalog and cannot be added to carts.

### 4.4 Cart
- `quantity`: integer, `1 ≤ quantity ≤ min(stock, 99)` — per-line cap of 99 confirmed.
- Adding an existing product increments quantity; the resulting quantity must still satisfy the rule above.
- A product with `stock = 0` cannot be added.

### 4.5 Checkout / Order
- Cart must be non-empty.
- Every line re-validated at order time: product exists, not deleted, `stock ≥ quantity`.
- `addressId` must identify an embedded User.addresses entry belonging to the requesting customer; snapshot fullName, street, city, state and postalCode into Order.shippingAddress.
- `paymentMethod`: placeholder flow only (Q2) — `cod` (cash on delivery) or `wallet`. No gateway in v1. The wallet may fund part of the total with COD covering the remainder.
- `walletAmountApplied`: finite major-unit amount with at most two decimals, `0 ≤ walletAmountApplied ≤ min(walletBalance, orderTotalAfterDiscount)`.
- `idempotencyKey`: **required header** (`Idempotency-Key`) on `POST /orders` (G2); a missing key → `400`. Keys are unique per customer; reuse with the same body returns the original order and does not double-debit stock or wallet; reuse with a different body → `409`.

### 4.6 Coupons
Evaluated in this order; first failure is returned:

1. Code not found → `COUPON_INVALID`.
2. `isActive = false` → `COUPON_INACTIVE`.
3. `now < startsAt` → `COUPON_NOT_STARTED`.
4. `now > expiresAt` → `COUPON_EXPIRED`.
5. `subtotal < minOrderValue` → `COUPON_MIN_NOT_MET` (message states the required amount).
6. Non-null `globalUsageLimit` reached by `globalUsageCount` → `COUPON_LIMIT_REACHED`.
7. Non-null `perCustomerUsageLimit` reached by that customer's qualifying orders for this coupon → `COUPON_LIMIT_REACHED`.

- Only one coupon per order.
- Discount is capped so it never exceeds the subtotal.
- Coupon codes are case-insensitive.
- `discountType` is `percentage` or `fixed`; `discountValue` may be decimal. API validation limits percentage to 100 and requires startsAt/expiresAt in chronological order. Usage limits are nullable positive integers.
- `isVisible=false` hides a coupon from suggestions without invalidating manual code entry.
- Global usage uses conditional updates at placement. Per-customer usage is checked against order records; full cross-document concurrency guarantees remain unverified under standalone MongoDB.
- Coupons are created and managed by **merchants** for their own products (Q15) — there is no admin/platform coupon interface. A coupon applies only to the issuing merchant's line items in a multi-merchant cart, and `minOrderValue` is checked against that merchant's subtotal. Store couponMerchantId and discountAmount on the order; no persisted per-line discountShare.

### 4.7 Reviews
- `rating`: integer 1–5.
- `comment`: 0–2000 characters.
- Requires a **delivered** order containing the product (Q6). A cancelled order never qualifies, and neither does a merely placed/processing/shipped one.
- One review per customer per product; a second attempt → `409`.

### 4.8 Wallet and cashback
- Balance is never negative.
- Cashback (Q9): a flat **10% of the order total after coupon discount** (including the wallet-funded portion), rounded down to two decimal places. Store cashbackAmount as pending with cashbackCreditedAt=null at placement; credit once on `Delivered`, then stamp cashbackCreditedAt.
- On reversal (cancellation/refund) when the customer has already spent the cashback, the balance is floored at zero and the unrecovered amount is recorded as a separate `shortfall_adjustment` transaction.
- All wallet changes are written as WalletTransaction entries linked by walletId: credits positive, spend_debit negative, cashback reversal negative, shortfall_adjustment negative. Returning a spent wallet portion uses a positive reversal. No balanceAfter field is persisted.
- Use conditional non-negative balance updates and explicit error/compensation handling. Multi-document transactions are not required under the owner's standalone adjustment; all-or-nothing order/wallet/ledger guarantees are not implemented by model alignment.

## 5. API Contract

Base path: `/api/v1`. Auth via **bearer JWT in the `Authorization` header** (Q7): the frontend stores the token and attaches it to each request. Tokens are time-limited and rejected when expired, malformed, or tampered. There is **no refresh-token rotation** in v1 — a new token is issued at each login. No cookies are used for auth, so CSRF protection is not required (G6/G11). Protected endpoints without a valid token return `401`.

### 5.1 Error envelope (all endpoints)

```json
{
  "error": {
    "code": "COUPON_MIN_NOT_MET",
    "message": "Order must be at least 1500.00 to use this coupon.",
    "details": { "minOrderValue": 1500 },
    "requestId": "req_01H..."
  }
}
```

- `code` is a stable, machine-readable string; `message` is human-readable and never contains stack traces, SQL, or secrets.
- `details` is optional and must not include sensitive data.
- Generic codes (G5): `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500). Domain-specific codes (e.g. `COUPON_MIN_NOT_MET`) are named throughout this spec.

### 5.2 Status codes

| Code | Use |
|---|---|
| 200 | Successful read/update |
| 201 | Resource created |
| 204 | Successful delete/logout |
| 400 | Malformed JSON, schema/validation failure |
| 401 | Missing/invalid/expired session |
| 403 | Authenticated but wrong role (role mismatches only — business-rule rejections use 422, per G1) |
| 404 | Resource not found **or** not owned by the caller (avoids leaking existence) |
| 409 | Conflict: duplicate email, duplicate review, insufficient stock, idempotency key reuse with different body |
| 422 | Business rule rejection: coupon rejected, wallet insufficient, cart empty |
| 429 | Rate limit exceeded (auth endpoints) |
| 500 | Unexpected server error (generic message only) |

### 5.3 Endpoints

**Auth**

| Method | Path | Auth | Request | Success |
|---|---|---|---|---|
| POST | `/auth/register` | public | `{name, email, password, role, securityQuestion, securityAnswer}` | 201 `{user, accessToken}` |
| POST | `/auth/login` | public | `{email, password}` | 200 `{user, accessToken, redirectTo}` |
| POST | `/auth/logout` | any | – | 204 (client discards the token) |
| GET | `/auth/me` | any | – | 200 `{user}` |
| POST | `/auth/forgot-password` | public | `{email, securityQuestion, securityAnswer, newPassword}` | 200 (generic response, no user enumeration) |

- Login failure returns `401` with code `INVALID_CREDENTIALS` for both unknown email and wrong password (no user enumeration).
- `redirectTo` is `/merchant/dashboard` for merchants and `/` for customers.
- `user` shape: `{id, name, email, role}`. Never includes `passwordHash`, the security answer, or tokens.
- Password recovery (Q3): the user answers their registered security question; a correct answer for the given email sets the new password. No email is sent in v1.

**Catalog (public)**

| Method | Path | Query / Response |
|---|---|---|
| GET | `/products` | `page` (default 1), `limit` (default 20, max 100), `q`, `category` (exact lowercase name), `minPrice`, `maxPrice`, `sort` ∈ {`price_asc`, `price_desc`, `rating`, `newest`} (default `newest`). Returns `{items[], page, limit, total}` |
| GET | `/products/:id` | Returns product with `stock`, `price`, `brand`, `imageUrl`, `averageRating`. 404 if inactive |

- `minPrice > maxPrice` → `400`.
- Popularity sorting is out of scope in v1 (Q8); no salesCount field is persisted.
- `q` search remains case-insensitive **substring** matching on name and description (G7): a case-insensitive regular expression over escaped input. Retain the original name/description text index for schema parity, but do not switch substring search to `$text`. The `category` filter (G8) matches the product's `category` string exactly.

**Merchant – products** (role `merchant`, scoped to own account)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/merchant/products` | `page`, `limit`, `q` | 200 paginated own products (including `stock`) |
| POST | `/merchant/products` | `{name, description, price, stock, category, brand?, imageUrl?}` | 201 `{product}` |
| PATCH | `/merchant/products/:id` | any subset of create fields | 200 `{product}` |
| DELETE | `/merchant/products/:id` | – | 204 (soft delete) |

- Another merchant's product ID returns `404`.
- Editing `stock` to a value below units already in other customers' carts does not remove those cart lines; checkout re-validates stock.

**Merchant – orders** (role `merchant`)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/merchant/orders` | `page`, `limit`, `status` | 200 paginated orders containing the merchant's products (only that merchant's lines shown, plus customer name and delivery address for fulfilment — G12) |
| PATCH | `/merchant/orders/:id/status` | `{status}` where status ∈ {`Processing`, `Shipped`, `Delivered`} | 200 `{order}` |

- Status moves forward only: `Placed → Processing → Shipped → Delivered` (cancellation per AC-94). Invalid transition → `422` `INVALID_STATUS_TRANSITION`.
- Merchants update delivery status themselves (Q11); there is no separate admin/logistics role in v1.

**Merchant – coupons** (role `merchant`, Q15)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/merchant/coupons` | `page`, `limit` | 200 paginated own coupons |
| POST | `/merchant/coupons` | `{code, discountType, discountValue, minOrderValue, startsAt, expiresAt, globalUsageLimit?, perCustomerUsageLimit?, isVisible?}` | 201 `{coupon}` |
| PATCH | `/merchant/coupons/:id` | any subset (including `isActive: false` to deactivate or `isVisible: false` to hide) | 200 `{coupon}` |

- Another merchant's coupon ID returns `404`.

**Cart** (role `customer`)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/cart` | – | 200 `{items[], subtotal, itemCount}`; each item includes current price and stock; lines for deleted/out-of-stock products are flagged `unavailable` |
| POST | `/cart/items` | `{productId, quantity}` | 200 `{cart}` (creates or increments) |
| PATCH | `/cart/items/:productId` | `{quantity}` | 200 `{cart}` |
| DELETE | `/cart/items/:productId` | – | 200 `{cart}` |
| DELETE | `/cart` | – | 204 |

- Cart is server-side and persists across sessions/devices (covers "save for future visits") (confirmed).
- Quantity over stock → `409` `INSUFFICIENT_STOCK` with `details.available`.

**Addresses** (role `customer`)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/addresses` | – | 200 `{items[]}` (own only) |
| POST | `/addresses` | address fields | 201 `{address}` |
| PATCH | `/addresses/:id` | any subset | 200 `{address}` |
| DELETE | `/addresses/:id` | – | 204 |

Address fields are label?, fullName, street, city, state, postalCode, type? and isDefault?. These endpoints mutate only the authenticated User.addresses subdocuments; there is no Address model.

**Checkout** (role `customer`)

| Method | Path | Request | Success |
|---|---|---|---|
| POST | `/checkout/preview` | `{addressId, paymentMethod, couponCode?, walletAmountApplied?}` | 200 `{subtotal, discountAmount, couponCode, walletAmountApplied, total, cashbackEstimate, items[]}` – no writes |

- Preview recomputes everything from server data; client-sent totals are ignored.
- Preview returns the same coupon/stock errors as order placement, so the UI can show reasons before the user commits.

**Orders** (role `customer`)

| Method | Path | Request | Success |
|---|---|---|---|
| POST | `/orders` | `{addressId, paymentMethod, couponCode?, walletAmountApplied?}` + `Idempotency-Key` header | 201 `{order}` |
| GET | `/orders` | `page`, `limit`, `status` | 200 paginated own orders, newest first |
| GET | `/orders/:id` | – | 200 `{order}` with items, shippingAddress snapshot, current status, placedAt/cancelledAt/cashbackCreditedAt and totals; 404 if not owned |
| POST | `/orders/:id/cancel` | – | 200 `{order}` – see AC-94 |

Planned order placement on standalone MongoDB (explicit failure handling and compensation are required; cross-document atomicity is not claimed):
1. Re-validate cart, stock, coupon, wallet balance.
2. Decrement stock per line with a conditional update (`stock ≥ qty`); a later failure must compensate completed writes.
3. Check per-customer coupon usage; reserve globalUsageCount conditionally if globalUsageLimit is non-null.
4. Debit wallet by walletAmountApplied and record a signed spend_debit linked to walletId.
5. Create order with productName/imageUrl/unitPrice snapshots, shippingAddress, couponMerchantId, discountAmount, walletAmountApplied, total and status `Placed`.
6. Record pending cashbackAmount with cashbackCreditedAt=null (credit on `Delivered`, §4.8).
7. Persist the rebuild-only idempotency record linked to the order.
8. Clear the cart.

**Reviews**

| Method | Path | Auth | Request | Success |
|---|---|---|---|---|
| GET | `/products/:id/reviews` | public | `page`, `limit`, `sort` ∈ {`newest`, `rating_desc`, `rating_asc`} | 200 paginated, includes reviewer first name only |
| POST | `/products/:id/reviews` | customer | `{rating, comment?}` | 201 `{review}` |
| PATCH | `/reviews/:id` | owner customer | `{rating?, comment?}` | 200 `{review}` |
| DELETE | `/reviews/:id` | owner customer | – | 204 |

- Review create/edit/delete recalculates the product's averageRating from Review documents; no ratingCount is persisted.

**Wallet** (role `customer`)

| Method | Path | Response |
|---|---|---|
| GET | `/wallet` | `page` (default 1), `limit` (default 20, max 100) → 200 `{balance, transactions[], page, limit, total}` (own only — G4) |

## 6. Functional Requirements by User Story

### US-1 User Registration and Login
- Customers and merchants can register via the same form with a role choice.
- Login issues a bearer JWT; logout is client-side token disposal.
- Authenticated users are redirected by role: merchants → `/merchant/dashboard`; customers → `/`.
- Unauthenticated access to protected routes redirects to `/login`; the API still returns `401` regardless of UI.
- Forgot password: **in v1** via the security question chosen at registration (Q3); no email flow.

### US-2 Product Management
- Merchant creates, edits, soft-deletes own products.
- Each product requires name, price, description, stock, and category (free-text).
- Image is a merchant-supplied URL string (Q12).

### US-3 Browse and Search
- Catalog shows name, price, primary image, and availability ("In stock" / "Out of stock" / "Only N left" when `stock ≤ 5`).
- Filter by category, price range; search by name/description text.
- Sort by price, rating, newest (popularity sort deferred, Q8).
- Paginated; default page size 20.

### US-4 Shopping Cart
- Add, change quantity, remove, clear.
- Totals recalculated on every change by the server.
- Quantity cannot exceed stock.
- Persisted server-side.

### US-5 Place an Order
- Customer selects delivery address and payment method.
- Stock and total validated server-side before confirmation.
- Order created with price snapshots; later price changes do not alter the order.
- Coupon optional (US-8).

### US-6 Order History
- List own orders; detail view with items, totals, shippingAddress, current status and available lifecycle timestamps. No statusHistory array or complete event timeline is persisted.
- Delivery status visible (`Placed`, `Processing`, `Shipped`, `Delivered`, `Cancelled`).
- Invoice download: deferred (Could).

### US-7 Reviews and Ratings
- Only customers with a delivered order containing the product may review.
- Edit or delete own review.
- Average rating shown on product.

### US-8 Discount Coupons
- Coupon applied at checkout via preview and order endpoints.
- Rejections return the specific reason code and a clear message.
- Discount reflected in payable total before payment.
- Restrictions by product/category/first-time customer: deferred (Could).

### US-9 Cashback Wallet
- Cashback rule (v1, Q9): **10% of the order total after coupon discount** (including the wallet-funded portion), rounded down to two decimal places; pending at placement and credited when the order is Delivered.
- Wallet balance viewable with transaction history.
- Wallet may pay part or all of an order (Should).
- Cashback reversed when the originating order is cancelled or refunded.
- Rate variation by category/promo/tier: deferred (Could).

## 7. Non-Functional Requirements

- **Performance (Q14):** search/filter feels under 1 second at 10,000 products; price/stock changes visible within 5 seconds; order-status updates visible within 10 seconds; cashback visible within 5 seconds of Delivered; 1,000 concurrent active shoppers with ≤10% degradation. Original indexes: User(email) unique; Product(merchantId), Product(name text, description text), Product(category, price), Product(brand), Product(averageRating desc); Cart(customerId) unique; Order(customerId), Order(status), Order(items.merchantId); Review(productId), Review(productId, customerId) unique; Coupon(merchantId), Coupon(code) unique, Coupon(merchantId, isVisible, isActive, expiresAt); Wallet(customerId) unique; WalletTransaction(walletId, createdAt desc); SearchTerm(term) unique, SearchTerm(count desc, lastSearchedAt desc). Retain rebuild-only IdempotencyKey(customerId, key) unique.
- **Security:** bcrypt/argon2 password hashing; bearer JWT with expiry; **no cookies and no CSRF requirement** (G6/G11 resolved by Q7); rate limiting on `/auth/*` at 20 requests per 15 minutes per IP+email (G3); helmet-style headers; input validated server-side; no secrets committed (use `.env`, which is never overwritten by tooling).
- **Logging:** structured logs with `requestId`; never log passwords, tokens, cookies, card/payment details, or full request bodies for auth endpoints.
- **Data integrity (Q13, revised 2026-11-19):** major-unit Number money with cent-safe service arithmetic; conditional updates for stock, global coupon usage and wallet balances. Use the existing standalone MongoDB connection without sessions or multi-document transactions. Cross-document rollback and concurrency guarantees are not provided by models alone; implement explicit error handling/compensation and report remaining gaps rather than claim transactional checkout.
- **Responsiveness:** all pages usable at 360 px width and up; Tailwind breakpoints `sm/md/lg`.
- **Accessibility:** form inputs labelled; error messages linked to fields.

## 8. Acceptance Criteria

Numbered for traceability. Each is a pass/fail test.

### US-1 Registration and Login
1. Registering with a valid customer payload returns `201` and no `passwordHash` in the response.
2. Registering with a valid merchant payload (including security question and answer) creates the merchant user; no separate store record exists (Q5).
3. Registering with an existing email returns `409` `EMAIL_TAKEN`.
4. Registering with a password under 8 characters or without a digit returns `400` with field-level details.
5. Registering with `role=admin` returns `400`.
6. Login with a wrong password returns `401` `INVALID_CREDENTIALS`.
7. Login with an unknown email returns `401` `INVALID_CREDENTIALS` with a response body identical to case 6.
8. Successful customer login returns `redirectTo: "/"`; merchant login returns `redirectTo: "/merchant/dashboard"`.
9. Login returns a time-limited bearer JWT; expired, malformed, or tampered tokens are rejected with `401` (Q7).
10. Logout returns `204` and subsequent `/auth/me` returns `401`.
11. Repeated failed logins from one IP beyond 20 per 15 minutes return `429` (G3).
12. Visiting `/merchant/dashboard` as a customer returns `403` from the API and the UI shows an access-denied page.

### US-2 Product Management
13. A merchant can create a product with name, price, description, and stock; response is `201`.
14. Creating a product with a missing field, non-positive price, or negative stock returns `400` with the offending field in `details`.
15. A merchant can update only their own store's products; updating another store's product returns `404`.
16. A customer calling any `/merchant/products` endpoint returns `403`.
17. Deleting a product sets it as deleted; it no longer appears in `/products` and returns `404` on `/products/:id`.
18. A product image value must match `http(s)://…` format and stay within 2048 characters; anything else returns `400` (Q12 — there is no file upload).
19. The product UI shows fallback art when the image URL fails to load.
20. `category` is required; an empty or over-length value returns `400` (Q4 — free text, nothing to validate against).

### US-3 Browse and Search
21. `GET /products` returns name, price, primary image, stock status for each item.
22. Default page size is 20; `limit=101` returns `400`.
23. Filtering by `category` returns only products in that category.
24. Filtering by `minPrice`/`maxPrice` returns only products within the inclusive range.
25. `minPrice > maxPrice` returns `400`.
26. `q` matches product names and descriptions case-insensitively.
27. `sort=price_asc` and `sort=price_desc` order by price; `sort=rating` orders by averageRating desc; `sort=newest` orders by createdAt desc (popularity sort is out of scope, Q8).
28. Products with `stock = 0` are shown as "Out of stock" and cannot be added to cart.
29. Products with `1 ≤ stock ≤ 5` show "Only N left".
30. Deleted products never appear in listings or search.

### US-4 Shopping Cart
31. Adding a product with `quantity ≤ stock` returns `200` with the updated cart.
32. Adding or setting quantity above available stock returns `409` `INSUFFICIENT_STOCK` with `details.available`.
33. Adding an existing product increments the line quantity rather than creating a duplicate line.
34. Setting quantity to `0` or a negative value returns `400`; removing an item uses `DELETE`.
35. Cart `subtotal` equals the sum of `unitPrice × quantity` for all available lines, computed server-side.
36. Changing a product's price updates the cart subtotal on the next `GET /cart`.
37. Cart contents are identical after logging out and back in, and on a second device.
38. A cart line whose product was deleted or whose stock dropped below its quantity is flagged `unavailable` in `GET /cart`.
39. A customer cannot read or modify another customer's cart (cart is derived from the session; no user ID parameter exists).

### US-5 Place an Order
40. Checkout preview returns totals without changing stock, wallet, coupon usage, or cart (verified by before/after comparison).
41. Placing an order with an empty cart returns `422` `CART_EMPTY`.
42. Placing an order where any line exceeds current stock returns `409` `INSUFFICIENT_STOCK` and creates no order, no stock change, and no wallet change.
43. A successful order decrements each product's stock by the ordered quantity atomically.
44. Two concurrent orders for the last unit of a product result in exactly one success and one `409`.
45. Order totals are computed server-side; a client-supplied `total` or `price` field is rejected with `400`.
46. Order lines store `unitPrice` at purchase time; a later price change does not alter the order.
47. `addressId` belonging to another customer returns `404`.
48. Invalid `paymentMethod` returns `400`.
49. Placing an order clears the customer's cart.
50. Repeating `POST /orders` with the same `Idempotency-Key` and body returns the original order (`201`) and creates no second order or stock/wallet change.
51. Reusing an `Idempotency-Key` with a different body returns `409`.

### US-6 Order History
52. `GET /orders` returns only the caller's orders, newest first, paginated.
53. `GET /orders/:id` for another customer's order returns `404`.
54. Order detail shows items with productName/imageUrl/unitPrice, subtotal, discountAmount, walletAmountApplied, total, shippingAddress, current status and available lifecycle timestamps (no statusHistory).
55. Order status values are limited to `Placed`, `Processing`, `Shipped`, `Delivered`, `Cancelled` (Q11, model-alignment revision).
56. Status changes made by the merchant are visible to the customer on the next fetch.

### US-7 Reviews and Ratings
57. A customer with no order for the product cannot create a review; the API returns `422` `REVIEW_NOT_ELIGIBLE` (G1 — a business rule, not a role mismatch).
58. A customer with a placed but not delivered order cannot create a review; the API returns `422` `REVIEW_NOT_ELIGIBLE`; a cancelled order never qualifies (Q6).
59. A customer with a delivered order can create one review with `rating` 1–5; ratings 0 or 6 return `400`.
60. A second review by the same customer for the same product returns `409`.
61. Editing a review by its owner updates it and recalculates averageRating.
62. Editing or deleting another customer's review returns `404`.
63. Deleting a review recalculates averageRating.

### US-8 Discount Coupons
64. A valid, active, in-date coupon with merchant subtotal ≥ minOrderValue and remaining global/per-customer usage is applied; total reflects discountAmount. Hidden coupons remain valid when entered manually.
65. An unknown code returns `422` `COUPON_INVALID`.
66. An inactive coupon returns `422` `COUPON_INACTIVE`.
67. A coupon before `startsAt` returns `422` `COUPON_NOT_STARTED`.
68. An expired coupon returns `422` `COUPON_EXPIRED`.
69. A merchant subtotal below minOrderValue returns `422` `COUPON_MIN_NOT_MET` with the required amount in details.
70. A coupon at its usage limit returns `422` `COUPON_LIMIT_REACHED`.
71. Coupon codes match case-insensitively (`save10` = `SAVE10`).
72. Discount never exceeds subtotal (a fixed coupon larger than subtotal yields payable = 0 and no negative totals).
73. Two concurrent orders using a coupon with one remaining use: exactly one succeeds.
74. Each rejection message is human-readable and identifies the reason; the UI displays it beside the coupon input.

### US-9 Cashback Wallet
75. After a successful order, pending cashbackAmount is 10% of the post-coupon total, rounded down to two decimals in major units; credit occurs when status becomes Delivered, then cashbackCreditedAt is stamped once (Q9).
76. A positive cashback_credit linked to walletId and orderId is recorded at credit time; no balanceAfter is persisted. Pending cashback causes no balance change.
77. `GET /wallet` returns the current balance and own transactions only.
78. A customer may apply walletAmountApplied up to min(balance, subtotal - discountAmount); exceeding it returns `422` `WALLET_INSUFFICIENT`.
79. A wallet-funded portion reduces total, and the order records walletAmountApplied and total correctly in major currency units.
80. Wallet balance never becomes negative under concurrent orders.
81. Cancelling a Placed or Processing order reverses pending/credited cashback, restores stock, sets cancelledAt, and returns walletAmountApplied via a positive reversal (Q10). No salesCount is persisted; no card/bank refund exists.
82. A cancelled order's cashback reversal cannot drive the balance below zero; if the balance is insufficient, the balance is floored at zero and the unrecovered amount is recorded as a `shortfall_adjustment` wallet transaction (Q9).
83. Cancelling a Shipped or Delivered order returns `422` `CANCEL_NOT_ALLOWED`.
84. Cancelling an order twice returns `422` and does not reverse anything twice.

### Global / Cross-cutting
85. Every error response matches the envelope in §5.1 with a stable `code`.
86. No response contains `passwordHash`, tokens, or payment details.
87. Server logs for auth and checkout do not contain passwords, tokens, cookies, or full bodies.
88. A customer requesting another customer's resource by ID receives `404`; a merchant requesting another store's product by ID receives `404`.
89. A role mismatch on any role-restricted endpoint returns `403`; a missing session returns `401`.
90. Catalog and order list endpoints are paginated and reject `limit` above 100.
91. Indexes listed in §7 exist (verified via migration/startup script).
92. All pages render without horizontal scrolling at 360 px width.
93. Cashback reversal on refund: an internal service method exists for refund-driven reversal (no public endpoint in v1) and is covered by the same logic as AC-81.
94. Cancel endpoint (`POST /orders/:id/cancel`) is available only while the order is Placed or Processing; Shipped and Delivered are refused (Q10).

### Resolved-decision additions (from Q3, Q15, G4)
95. Password recovery: answering the registered security question correctly for a known email sets the new password; a wrong answer or unknown email returns a generic response with no enumeration (Q3).
96. A merchant can create a coupon scoped to their own products; applying it discounts only that merchant's line items (Q15).
97. A coupon's minOrderValue is checked against the issuing merchant's subtotal in a multi-merchant cart (Q15).
98. Only the issuing merchant can list, edit, or deactivate their own coupons; another merchant's coupon ID returns `404` (Q15).
99. `GET /wallet` accepts `page`/`limit`, defaults `limit` to 20, and rejects `limit` above 100 with `400` (G4).

## 9. Resolved Decisions (previously: Open Questions)

Resolved by the product owner on 2026-11-18. The body of this spec has been updated to match; the implementation plan must follow these decisions.

| ID | Decision |
|---|---|
| Q1 | Revised by model alignment on 2026-11-19: single currency, major-unit Number storage matching Shopverse; service results use two decimals. Display is a frontend choice. |
| Q2 | Placeholder payment: `cod` and `wallet`, combinable (wallet part + COD remainder). No gateway in v1. |
| Q3 | Forgot password **in v1**, via a platform-provided security question chosen at registration; no email flow. |
| Q4 | Categories are a required free-text lowercase string on the product; no Category collection, no governed list; one category per product. |
| Q5 | One cart may span merchants → **one order**, not split; items carry the owning merchant; merchants see only their lines. No Store entity — the merchant account is the store. |
| Q6 | Review eligibility = a **delivered** order containing the product; no review after cancellation. |
| Q7 | **Bearer JWT** in the `Authorization` header; time-limited, no refresh rotation; no cookies, so no CSRF. |
| Q8 | Popularity sorting is out of scope in v1; sort by newest/price/averageRating. No sales counter is persisted. |
| Q9 | Cashback = flat **10% of the post-coupon total** (including the wallet-funded part), pending at placement, **credited on delivery**; reversal floors the balance at zero and records a `shortfall_adjustment` transaction. |
| Q10 | Customer self-cancellation in v1 until **Shipped** (Placed/Processing cancellable; Shipped/Delivered refused). Wallet portion returns to the wallet; no card/bank refund. |
| Q11 | Merchants update delivery status themselves (`Placed → Processing → Shipped → Delivered`); no admin/logistics role. |
| Q12 | Images are merchant-supplied **URL strings** (format + max-length validated); no upload/storage layer. |
| Q13 | Revised by the owner on 2026-11-19: use the existing standalone MongoDB with a simple connection; no replica-set enforcement or transaction requirement. Conditional updates do not imply cross-document atomicity. |
| Q14 | Search/filter under 1 s at 10,000 products; price/stock within 5 s; status within 10 s; cashback within 5 s; 1,000 concurrent shoppers with ≤10% degradation. |
| Q15 | Merchants create, edit, deactivate and hide their own coupons, scoped to their own products and subtotal. |

Gap resolutions (issues found during planning, decided alongside Q1–Q15): **G1** `REVIEW_NOT_ELIGIBLE` → `422`; **G2** `Idempotency-Key` required header on `POST /orders`, missing → 400, unique per customer, different body → 409; **G3** auth rate limit 20 requests / 15 minutes per IP+email; **G4** `/wallet?page&limit`, default 20, max 100; **G5** generic codes `VALIDATION_ERROR` / `UNAUTHORIZED` / `FORBIDDEN` / `NOT_FOUND` / `CONFLICT` / `RATE_LIMITED` / `INTERNAL_ERROR`; **G6/G11** moot (no cookies); **G7** substring search via escaped regex, retaining the original text index for parity (2026-11-19 revision); **G8** category filter matches the string exactly; **G9** plan saved as `specs/shopverse/plan.md`; **G10** moot (no Store entity, no store name); **G12** merchants see their lines plus customer name and delivery address.

## 10. Next Steps

1. ~~Human reviewer answers Q1–Q15 and corrects any [ASSUMPTION] items.~~ Done — see §9.
2. ~~Spec is updated and approved.~~ Done — this revision.
3. Plan approved and foundation implemented on 2026-11-19; model-alignment revision explicitly requested by the owner the same day.
4. Implement remaining user-story tasks against this revised model contract. Existing-data conversion/index replacement requires separate approval; do not overwrite `.env` or reset data.

## 11. Profile Page Addendum (approved by the product owner, 2026-11-19)

Scope: improves the existing customer profile page at `/profile`. Sections 1–10 are unchanged. Only the customer role gets the new profile features.

| ID | Requirement |
|---|---|
| PR-1 | The profile header shows avatar (image URL, or initials when none is set), name, email, role and member-since date. |
| PR-2 | A customer can edit their name and avatar URL with `PATCH /auth/me`. Name is 2–60 characters. `avatarUrl` is an optional `http`/`https` URL up to 500 characters; an empty string clears it. Email and role cannot be changed here. |
| PR-3 | A customer can change their password with `POST /auth/change-password` using `currentPassword` and `newPassword`. The new password must be at least 8 characters and differ from the current one. A wrong current password returns `400 VALIDATION_ERROR` with `field: "currentPassword"`, not `401`, so the session is kept. The endpoint is rate-limited with the login limiter. |
| PR-4 | A customer can reorder: add the available items of a past order to the cart. Items that cannot be added (inactive, out of stock or removed) are reported to the customer, never dropped silently. |
| PR-5 | "My reviews" also lists products from delivered orders that the customer has not reviewed yet, with a write-review action that uses the existing review endpoints (Q6 eligibility). |
| PR-6 | The profile overview shows the order count and wallet balance. The page is responsive and supports light and dark themes. |

Security: passwords and security answers are never returned or logged; the new endpoints require authentication; `avatarUrl` is validated on the server.

Data: `User` gains an optional `avatarUrl` string (default `''`). This is additive and needs no migration of existing records.

Out of scope for this addendum: a pending-cashback breakdown on the wallet tab, sign-out of all devices, wishlist, account deletion and data export.
