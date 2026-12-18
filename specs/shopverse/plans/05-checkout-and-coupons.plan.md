# 05 — Checkout & Coupons

**Summary:** Turn a cart into an order. Covers delivery addresses, the no-write checkout **preview**,
coupon evaluation + application (merchant-scoped), wallet application, and the idempotent
`POST /orders` placement algorithm with explicit compensation on standalone MongoDB.

**Role(s):** `customer`.

**Spec refs:** US-5 (§6), US-8 (§6), §4.5, §4.6, §4.8 (wallet apply), §5.3 (Addresses, Checkout,
Orders placement); ACs **40–51**, **64–74**, **78–80**, **96–97**; decisions Q2, Q5, Q13, Q15,
gaps G2.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md), [Cart](./04-cart.plan.md),
merchant [coupons](./09-merchant.plan.md), and [Wallet](./07-wallet-and-cashback.plan.md) (for
balance debit + pending cashback). Reversal/credit mechanics live in the Wallet plan.

---

## 1. Scope

**In:** embedded-address CRUD, `POST /checkout/preview`, coupon validation/application, wallet
application at checkout, `POST /orders` (idempotent) and its placement/compensation algorithm,
clearing the cart on success.

**Out:** order history/detail/cancel ([Orders plan](./06-orders.plan.md)), merchant **coupon
management** ([Merchant plan](./09-merchant.plan.md)), cashback **credit on delivery** and
**reversal** ([Wallet plan](./07-wallet-and-cashback.plan.md)), real payment gateways (v1 is
`cod`/`wallet` only).

---

## 2. Data model

**Embedded address** (on `User.addresses[]`): `id, label?, fullName, street, city, state,
postalCode, type?('shipping'|'billing'), isDefault?`, timestamps. There is **no** Address collection.

**`models/Order.js`** (created here):
`customerId` (immutable), `items[{productId, merchantId, productName, imageUrl, unitPrice,
quantity}]`, `shippingAddress` (snapshot), `paymentMethod`, `couponCode`, `couponMerchantId`,
`discountAmount`, `walletAmountApplied`, `cashbackAmount`, `cashbackCreditedAt` (nullable),
`subtotal`, `total`, `status` (default `Placed`), `placedAt`, `cancelledAt`, timestamps.
Indexes: `Order(customerId)`, `Order(status)`, `Order(items.merchantId)`.

**`models/Coupon.js`** (schema shared with Merchant plan): `merchantId` (immutable),
`code` (unique, uppercase), `discountType('percentage'|'fixed')`, `discountValue`, `minOrderValue`,
`globalUsageLimit?`, `perCustomerUsageLimit?`, `globalUsageCount`, `startsAt`, `expiresAt`,
`isActive`, `isVisible`.

**`models/IdempotencyKey.js`** (rebuild-only): `customerId`, `key`, `requestHash` (64 hex),
`orderId`, unique on `(customerId, key)`.

---

## 3. API contract (`/api/v1`, customer)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/addresses` | – | 200 `{items[]}` (own only) |
| POST | `/addresses` | address fields | 201 `{address}` |
| PATCH | `/addresses/:id` | any subset | 200 `{address}` |
| DELETE | `/addresses/:id` | – | 204 |
| POST | `/checkout/preview` | `{addressId, paymentMethod, couponCode?, walletAmountApplied?}` | 200 `{subtotal, discountAmount, couponCode, walletAmountApplied, total, cashbackEstimate, items[]}` — **no writes** |
| POST | `/orders` | same body + **`Idempotency-Key` header** | 201 `{order}` |

---

## 4. Validation & business rules

### 4.1 Checkout (§4.5)
- Cart must be non-empty → else `422 CART_EMPTY`.
- Every line re-validated: product exists, active, `stock ≥ quantity` → else `409 INSUFFICIENT_STOCK`.
- `addressId` must belong to the requesting customer; snapshot `fullName/street/city/state/
  postalCode` into `shippingAddress`. Another customer's address → `404`.
- `paymentMethod` ∈ `cod | wallet` (combinable: wallet funds part, COD covers the rest). Invalid →
  `400`.
- Client-supplied `total`/`price` fields → `400` (totals are server-computed only).
- **`Idempotency-Key` header required** on `POST /orders` (missing → `400`). Unique per customer;
  **same key + same body** returns the original order (`201`, no second write); **same key +
  different body** → `409`.

### 4.2 Coupons (§4.6) — evaluate in order, return first failure
1. not found → `COUPON_INVALID`
2. `isActive=false` → `COUPON_INACTIVE`
3. `now < startsAt` → `COUPON_NOT_STARTED`
4. `now > expiresAt` → `COUPON_EXPIRED`
5. merchant `subtotal < minOrderValue` → `COUPON_MIN_NOT_MET` (state required amount)
6. `globalUsageLimit` reached → `COUPON_LIMIT_REACHED`
7. `perCustomerUsageLimit` reached (by that customer's qualifying orders) → `COUPON_LIMIT_REACHED`

- Codes are **case-insensitive**; only **one coupon per order**.
- A coupon applies **only to the issuing merchant's line items** (Q15); `minOrderValue` is checked
  against **that merchant's** subtotal (AC-97). Store `couponMerchantId` + `discountAmount`; no
  per-line discount share persisted.
- Discount is **capped at the subtotal** (never negative total). `isVisible=false` still applies when
  typed manually. All coupon rejections are `422`.

### 4.3 Wallet apply (§4.8)
- `walletAmountApplied`: ≤ two decimals, `0 ≤ walletAmountApplied ≤ min(walletBalance,
  orderTotalAfterDiscount)`; exceeding → `422 WALLET_INSUFFICIENT`.
- Cashback is **pending** at placement (10% of post-coupon total, rounded down) with
  `cashbackCreditedAt=null`; it is credited on delivery (Wallet plan).

**Error codes:** `CART_EMPTY` (422), `INSUFFICIENT_STOCK` (409), `WALLET_INSUFFICIENT` (422),
`COUPON_INVALID`/`COUPON_INACTIVE`/`COUPON_NOT_STARTED`/`COUPON_EXPIRED`/`COUPON_MIN_NOT_MET`/
`COUPON_LIMIT_REACHED` (all 422), `CONFLICT` (409, idempotency), `NOT_FOUND` (404),
`VALIDATION_ERROR` (400).

---

## 5. Placement algorithm (standalone MongoDB — compensate, don't claim atomicity)

Run inside `services/orderService.js`:

1. **Re-validate** cart, per-line stock, coupon, and wallet balance from live data.
2. **Decrement stock** per line with a conditional update (`stock ≥ qty`). On any later failure,
   **compensate** by restoring the increments already made.
3. **Coupon usage:** check per-customer usage; if `globalUsageLimit` is non-null, **reserve**
   `globalUsageCount` with a conditional update (lose the race → `COUPON_LIMIT_REACHED`).
4. **Debit wallet** by `walletAmountApplied`; record a signed `spend_debit` linked to `walletId`
   (conditional non-negative balance update).
5. **Create order** with `productName/imageUrl/unitPrice` snapshots, `shippingAddress`,
   `couponMerchantId`, `discountAmount`, `walletAmountApplied`, `total`, `status:'Placed'`,
   `placedAt`.
6. **Record pending cashback** (`cashbackAmount`, `cashbackCreditedAt=null`).
7. **Persist the idempotency record** linked to the order.
8. **Clear the cart.**

Every step after (2) that fails must undo completed writes (restore stock, re-credit wallet, release
coupon reservation) and surface a clear error. Report residual concurrency gaps honestly.

---

## 6. Backend build steps

1. **`models/Order.js`**, **`models/Coupon.js`** (if not already from Merchant plan),
   **`models/IdempotencyKey.js`** per §2.
2. **`services/addressService.js`** — CRUD over `User.addresses` sub-docs (ownership enforced;
   single default handling).
3. **`services/couponService.js`** — `evaluateCoupon({code, customerId, merchantSubtotals})`
   implementing the §4.2 order and returning `{couponMerchantId, discountAmount}` or the first error;
   `reserveGlobalUsage` conditional update.
4. **`services/orderService.js`**
   - `preview(customerId, body)`: recompute everything from server data, apply coupon + wallet,
     return totals + `cashbackEstimate`; **no writes**. Returns the same coupon/stock errors as
     placement so the UI can pre-warn.
   - `placeOrder(customerId, body, idempotencyKey)`: implement §5; honour idempotency (same body →
     original order; different body → `409`).
5. **`controllers/`** — `addressController`, `orderController` (`preview`, `create`); reject
   client-sent totals; require `Idempotency-Key`.
6. **Routes:** `addressRoutes`, a checkout route for preview, `orderRoutes` (`POST /orders` here;
   list/detail/cancel in Orders plan). All behind `authenticate` + `authorize('customer')`.

---

## 7. Frontend build steps

1. **`services/addressApi.js`**, **`services/orderApi.js`** (`preview`, `placeOrder`),
   **`services/couponApi.js`** (for merchant side) — customer checkout uses preview/place.
2. **`hooks/useAddresses.js`** — list/create/select default address.
3. **`pages/CheckoutPage.jsx`** — address picker + inline embedded-address form
   (street/label/type/isDefault), payment method (`cod`/`wallet`), coupon input with the rejection
   message **beside the input** (AC-74), wallet-apply control, a live **preview** (subtotal,
   discountAmount, walletAmountApplied, total, cashbackEstimate), and a place-order button that
   generates a fresh **Idempotency-Key** per attempt.
4. **`components/` (checkout)** — address form, order summary, coupon field. On success, clear the
   cart and route to the order detail/confirmation.

---

## 8. Acceptance criteria

**Placement (US-5):**
- [ ] **40** preview changes no stock/wallet/coupon/cart (before/after comparison).
- [ ] **41** empty cart → `422 CART_EMPTY`.
- [ ] **42** any line over stock → `409 INSUFFICIENT_STOCK`, no order/stock/wallet change.
- [ ] **43** success decrements each product's stock by the ordered quantity.
- [ ] **44** two concurrent orders for the last unit → exactly one success, one `409`.
- [ ] **45** client-supplied `total`/`price` → `400`.
- [ ] **46** lines store `unitPrice` at purchase time; later price change doesn't alter the order.
- [ ] **47** `addressId` of another customer → `404`.
- [ ] **48** invalid `paymentMethod` → `400`.
- [ ] **49** placing an order clears the cart.
- [ ] **50** same `Idempotency-Key` + body → original order, no second write.
- [ ] **51** same key + different body → `409`.

**Coupons (US-8):**
- [ ] **64** valid/active/in-date coupon with merchant subtotal ≥ min + remaining usage applies;
      hidden coupons apply when typed.
- [ ] **65–70** `COUPON_INVALID` / `COUPON_INACTIVE` / `COUPON_NOT_STARTED` / `COUPON_EXPIRED` /
      `COUPON_MIN_NOT_MET` (with required amount) / `COUPON_LIMIT_REACHED`.
- [ ] **71** codes match case-insensitively.
- [ ] **72** discount never exceeds subtotal (payable floored at 0).
- [ ] **73** two concurrent orders, one remaining use → exactly one succeeds.
- [ ] **74** rejection message human-readable, shown beside the coupon input.
- [ ] **96** coupon discounts only the issuing merchant's lines.
- [ ] **97** `minOrderValue` checked against the issuing merchant's subtotal.

**Wallet apply:**
- [ ] **78** apply up to `min(balance, subtotal − discount)`; exceeding → `422 WALLET_INSUFFICIENT`.
- [ ] **79** wallet-funded portion reduces total; order records `walletAmountApplied`/`total`.
- [ ] **80** balance never negative under concurrent orders.

---

## 9. Test plan

- **Unit:** coupon evaluation order (65–71), discount cap (72), cent-safe totals + cashback estimate.
- **Supertest incl. concurrency + idempotency:** preview no-write (40), empty/stock/address/payment
  (41,42,47,48), stock decrement + concurrency (43,44), reject client totals (45), snapshot
  immutability (46), cart cleared (49), idempotency (50,51), coupon scoping (96,97), coupon
  concurrency (73), wallet apply + concurrency (78,79,80).
- **RTL:** coupon error beside input (74); preview rendering.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
