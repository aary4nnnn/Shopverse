# 09 — Merchant (Dashboard, Products, Coupons, Orders)

**Summary:** Everything a merchant does: a dashboard shell, full product CRUD (soft-delete +
restore), coupon management scoped to their own products, and order fulfilment (forward-only status
updates on orders containing their items).

**Role(s):** `merchant` (every endpoint here is `authenticate` + `authorize('merchant')`).

**Spec refs:** US-2 (§6), §4.3, §4.6 (coupon fields), §5.3 (Merchant products/orders/coupons);
ACs **13–20**, **55–56**, **96**, **98**; decisions Q4, Q11, Q12, Q15, gap G12.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md). Products built here feed
[Catalogue](./02-catalogue-and-discovery.plan.md); coupons feed
[Checkout](./05-checkout-and-coupons.plan.md); the Delivered transition triggers cashback credit in
the [Wallet plan](./07-wallet-and-cashback.plan.md).

> **API path note.** The spec §5 documents these under `/merchant/*`. The **reference
> implementation in this repo** groups them into shared route files instead (see each section). Pick
> one convention and keep it consistent; the business rules below are identical either way.

---

## 1. Scope

**In:** merchant dashboard + layout shell; product create/list/detail/update/soft-delete/restore;
coupon create/list/detail/update/deactivate/hide; merchant order list (own lines only) + forward
status transitions.

**Out:** customer-side catalogue/cart/checkout/orders; coupon **application** at checkout (Checkout
plan); admin moderation (Admin plan).

---

## 2. Data model

- **`Product`** (owned here): `merchantId` (immutable), `name, description, price, stock, category,
  brand, imageUrl, isActive, averageRating`, timestamps. Indexes: `Product(merchantId)`,
  `Product(category, price)`, `Product(brand)`, `Product(averageRating desc)`, name/description text.
- **`Coupon`**: `merchantId` (immutable), `code` (unique, **uppercase**), `discountType`,
  `discountValue`, `minOrderValue`, `globalUsageLimit?`, `perCustomerUsageLimit?`, `globalUsageCount`,
  `startsAt`, `expiresAt`, `isActive`, `isVisible`. Indexes: `Coupon(merchantId)`, `Coupon(code)`
  unique, `Coupon(merchantId, isVisible, isActive, expiresAt)`.
- **`Order`** (read/updated here): merchant sees only `items` where `items.merchantId` is theirs;
  index `Order(items.merchantId)`.

---

## 3. API contract (role `merchant`)

**Spec §5 contract** (left) vs **reference-impl paths** (right):

| Operation | Spec §5 | Reference impl |
|---|---|---|
| List own products | `GET /merchant/products` | `GET /api/products/mine` |
| Get own product | — | `GET /api/products/mine/:id` |
| Create product | `POST /merchant/products` | `POST /api/products` |
| Update product | `PATCH /merchant/products/:id` | `PATCH /api/products/:id` |
| Soft-delete product | `DELETE /merchant/products/:id` | `DELETE /api/products/:id` |
| Restore product | — | `POST /api/products/:id/restore` |
| List own coupons | `GET /merchant/coupons` | `GET /api/coupons/mine` |
| Create coupon | `POST /merchant/coupons` | `POST /api/coupons` |
| Update/deactivate coupon | `PATCH /merchant/coupons/:id` | `PATCH /api/coupons/:id` |
| List merchant orders | `GET /merchant/orders` | `GET /api/orders/merchant` |
| Update order status | `PATCH /merchant/orders/:id/status` | `PATCH /api/orders/:id/status` |

Request/response shapes:
- Create product: `{name, description, price, stock, category, brand?, imageUrl?}` → `201 {product}`.
- Create coupon: `{code, discountType, discountValue, minOrderValue, startsAt, expiresAt,
  globalUsageLimit?, perCustomerUsageLimit?, isVisible?}` → `201 {coupon}`.
- Update order status: `{status}` where status ∈ `{Processing, Shipped, Delivered}` → `200 {order}`.

---

## 4. Validation & business rules

### 4.1 Products (§4.3)
- `name` 3–150; `description` 10–5000; `price` finite, `> 0`, `≤ 100000.00`, ≤ 2 decimals;
  `stock` integer `0–1,000,000`; `category` required lowercase 2–50 (free-text, no governed list);
  `imageUrl` optional `http(s)://…` ≤ 2048. Missing/invalid field → `400` with the field in `details`.
- **Soft delete** sets `isActive=false` (historical orders stay valid); inactive products are hidden
  from catalogue and cannot be carted. `restore` flips it back.
- A merchant may only touch **their own** products; another merchant's product id → `404`.

### 4.2 Coupons (Q15)
- `discountType` ∈ `percentage|fixed`; percentage ≤ 100; `discountValue` may be decimal;
  `startsAt`/`expiresAt` required and chronological; usage limits are nullable positive integers.
- `code` stored uppercase, unique; `isVisible=false` hides from suggestions but still works when
  typed; `isActive=false` deactivates.
- Only the **issuing merchant** can list/edit/deactivate; another merchant's coupon id → `404`
  (AC-98). (Application scoping — only the issuer's lines, min vs issuer subtotal — is enforced in the
  [Checkout plan](./05-checkout-and-coupons.plan.md), AC-96/97.)

### 4.3 Orders / fulfilment (Q11, G12)
- Merchant order list shows **only that merchant's line items**, plus the **customer name and
  delivery address** for fulfilment (G12).
- Status moves **forward only**: `Placed → Processing → Shipped → Delivered`; any other transition →
  `422 INVALID_STATUS_TRANSITION`.
- Marking an order **Delivered** triggers cashback **credit** (Wallet plan) and stamps
  `cashbackCreditedAt`.

**Error codes:** `VALIDATION_ERROR` (400), `NOT_FOUND` (404), `INVALID_STATUS_TRANSITION` (422),
`FORBIDDEN` (403, role), `CONFLICT` (409, duplicate coupon code).

---

## 5. Backend build steps

1. **`models/Product.js`**, **`models/Coupon.js`** per §2 (with indexes + JSON transform).
2. **`services/productService.js`** (write side): `createProduct`, `listMyProducts`, `getMyProduct`,
   `updateProduct`, `softDelete`, `restore` — all enforce `merchantId` ownership (`404` otherwise)
   and §4.1 validation.
3. **`services/couponService.js`** (management side): `createCoupon`, `listMyCoupons`,
   `getMyCoupon`, `updateCoupon` (incl. `isActive`/`isVisible`) — ownership + §4.2 validation;
   uppercase/unique `code`.
4. **`services/orderService.js`** (merchant side): `listMerchantOrders` (filter to own lines + attach
   customer name/address), `updateOrderStatus` (forward-only; on `Delivered` call
   `walletService.creditCashback`).
5. **Controllers/routes:** `productController` + `productRoutes`, `couponController` +
   `couponRoutes`, `orderController` + `orderRoutes` (merchant handlers). Guard every merchant route
   with `authenticate` + `authorize('merchant')`.

---

## 6. Frontend build steps

1. **Services:** `productApi` (`listMine`, `getMine`, `create`, `update`, `remove`, `restore`),
   `couponApi` (`listMine`, `create`, `update`, `remove`), `orderApi` (`listMerchant`,
   `updateStatus`).
2. **`components/merchant/MerchantLayout.jsx`** — a dedicated sidebar shell (not the storefront
   chrome) wrapping the merchant routes.
3. **`pages/MerchantDashboardPage.jsx`** — overview: product count, recent/open orders, active
   coupons, quick links.
4. **Product pages:** `pages/merchant/ProductListPage.jsx` (list + soft-delete/restore),
   `pages/merchant/ProductFormPage.jsx` (create/edit: name, description, major-unit price, stock,
   category, optional brand/imageUrl with `ProductImage` preview).
5. **Coupon pages:** `pages/merchant/CouponListPage.jsx`,
   `pages/merchant/CouponFormPage.jsx` (discountType/value, minOrderValue, required dates, nullable
   limits, `isActive`/`isVisible` toggles).
6. **Orders:** `pages/merchant/MerchantOrdersPage.jsx` — own line items, customer name + shipping
   address, and **title-case next-status** buttons that only offer forward transitions.
7. **Routing:** nest all under `ProtectedRoute allowedRoles={['merchant']}` with `MerchantLayout`
   (see `App.jsx`), e.g. `/merchant/dashboard`, `/merchant/products`, `/merchant/coupons`,
   `/merchant/orders`.

---

## 7. Acceptance criteria

**Products (US-2):**
- [ ] **13** create product (name, price, description, stock) → `201`.
- [ ] **14** missing field / non-positive price / negative stock → `400` with offending field.
- [ ] **15** update only own products; another store's product → `404`.
- [ ] **16** customer hitting any merchant product endpoint → `403`.
- [ ] **17** delete marks as deleted; gone from `/products`, `404` on detail.
- [ ] **18** image must match `http(s)://…` ≤ 2048, else `400`.
- [ ] **19** UI shows fallback art on broken image URL.
- [ ] **20** `category` required; empty/over-length → `400`.

**Coupons / orders:**
- [ ] **98** only the issuing merchant can list/edit/deactivate; another's coupon id → `404`.
- [ ] **55** status ∈ `Placed|Processing|Shipped|Delivered|Cancelled`.
- [ ] **56** merchant status changes visible to the customer on next fetch.
- [ ] Invalid/backward status transition → `422 INVALID_STATUS_TRANSITION`.
- [ ] Marking `Delivered` credits cashback (verify with the [Wallet plan](./07-wallet-and-cashback.plan.md)).

---

## 8. Test plan

- **Supertest:** product CRUD validation + ownership `404` (13,14,15,17,18,20), customer→merchant
  `403` (16), coupon ownership `404` (98), forward-only transitions (`INVALID_STATUS_TRANSITION`),
  merchant order list shows only own lines + customer/address (G12), Delivered → cashback credit.
- **RTL:** product form validation + `ProductImage` fallback (19); status buttons offer only forward
  transitions; coupon form.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
