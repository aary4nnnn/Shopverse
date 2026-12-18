# 06 — Orders (History, Detail & Cancellation)

**Summary:** The customer's view of placed orders — a paginated history, a detail view with item
snapshots/totals/status/lifecycle timestamps, and self-service cancellation while an order is
`Placed` or `Processing`.

**Role(s):** `customer`. (Merchant status updates are in the [Merchant plan](./09-merchant.plan.md).)

**Spec refs:** US-6 (§6), §5.3 Orders; ACs **52–56**, **81** (effects), **83–84**, **94**;
decisions Q10, Q11.

**Prerequisites:** [Checkout](./05-checkout-and-coupons.plan.md) (orders exist). Cancellation's
wallet/cashback effects are implemented in the [Wallet plan](./07-wallet-and-cashback.plan.md); this
plan owns the cancel **endpoint, status rules, stock restore, and `cancelledAt`**.

---

## 1. Scope

**In:** `GET /orders` (own, paginated, newest first), `GET /orders/:id` (own; `404` otherwise),
`POST /orders/:id/cancel` (Placed/Processing only), the order-history and order-detail pages, and
the cancel action UI.

**Out:** placing orders (Checkout plan), merchant status transitions (Merchant plan), cashback
credit/reversal ledger mechanics (Wallet plan), invoice/PDF download (deferred).

---

## 2. Data model

Reads `models/Order.js` (defined in the [Checkout plan](./05-checkout-and-coupons.plan.md)). Relevant
fields for this plan: `items[]` snapshots, `subtotal`, `discountAmount`, `walletAmountApplied`,
`cashbackAmount`, `cashbackCreditedAt`, `total`, `status`, `placedAt`, `cancelledAt`.

- `status` ∈ `Placed | Processing | Shipped | Delivered | Cancelled` (Q11).
- **No** `statusHistory` array is persisted — only current status + available lifecycle timestamps.
- Index `Order(customerId)`, `Order(status)` support history + filtering.

---

## 3. API contract (`/api/v1/orders`, customer)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/orders` | `page`, `limit`, `status` | 200 paginated own orders, newest first |
| GET | `/orders/:id` | – | 200 `{order}` (items, shippingAddress snapshot, status, placedAt/cancelledAt/cashbackCreditedAt, totals); `404` if not owned |
| POST | `/orders/:id/cancel` | – | 200 `{order}` (see §4) |

---

## 4. Validation & business rules

- **Ownership:** `GET /orders` returns only the caller's orders; `GET /orders/:id` for someone
  else's order → `404` (not `403`).
- **Pagination:** `limit` capped at 100 → `400` above; newest first.
- **Status visibility:** merchant status changes are visible on the customer's next fetch.
- **Cancellation (Q10, AC-94):** allowed only while `Placed` or `Processing`. On cancel:
  1. restore stock for each line,
  2. set `status='Cancelled'` and stamp `cancelledAt`,
  3. trigger the wallet/cashback reversal (reverse pending/credited cashback, return
     `walletAmountApplied` as a positive reversal) — **mechanics in the Wallet plan** (AC-81, 82).
- Cancelling a `Shipped` or `Delivered` order → `422 CANCEL_NOT_ALLOWED` (AC-83).
- Cancelling an already-cancelled order → `422`, and nothing is reversed twice (AC-84).

**Error codes:** `CANCEL_NOT_ALLOWED` (422), `NOT_FOUND` (404), `VALIDATION_ERROR` (400).

---

## 5. Backend build steps

1. **`services/orderService.js`** (extend the file from the Checkout plan)
   - `listOrders(customerId, {page, limit, status})`: own orders, newest first, paginated.
   - `getOrder(customerId, id)`: own order or `404`.
   - `cancelOrder(customerId, id)`: guard status (`Placed`/`Processing` only, else
     `CANCEL_NOT_ALLOWED`); restore stock; set `Cancelled` + `cancelledAt`; call the wallet-service
     reversal (idempotent so a double-cancel reverses nothing twice).
2. **`controllers/orderController.js`** — add `list`, `getOne`, `cancel` handlers.
3. **`routes/orderRoutes.js`** — add `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel`
   behind `authenticate` + `authorize('customer')`.

---

## 6. Frontend build steps

1. **`services/orderApi.js`** — add `listOrders`, `getOrder`, `cancelOrder`.
2. **`pages/OrderHistoryPage.jsx`** — paginated list, status filter + badges, newest first, links to
   detail; reorder affordance may defer to the [Profile plan](./08-customer-profile.plan.md).
3. **`pages/OrderDetailPage.jsx`** — item snapshots (productName/imageUrl/unitPrice), subtotal,
   discountAmount, walletAmountApplied, cashbackAmount, total, shippingAddress, current status,
   lifecycle timestamps; a **Cancel** button shown only when `Placed`/`Processing` with a confirm
   dialog and clear post-cancel feedback.
4. **`components/orders/*`** — order card, status badge, order summary, cancel confirm modal.

---

## 7. Acceptance criteria

- [ ] **52** `GET /orders` returns only the caller's orders, newest first, paginated.
- [ ] **53** `GET /orders/:id` for another customer → `404`.
- [ ] **54** detail shows items (productName/imageUrl/unitPrice), subtotal, discountAmount,
      walletAmountApplied, total, shippingAddress, status, lifecycle timestamps (no statusHistory).
- [ ] **55** status ∈ `Placed|Processing|Shipped|Delivered|Cancelled`.
- [ ] **56** merchant status changes visible on the next customer fetch.
- [ ] **83** cancelling `Shipped`/`Delivered` → `422 CANCEL_NOT_ALLOWED`.
- [ ] **84** cancelling twice → `422`, nothing reversed twice.
- [ ] **94** cancel endpoint available only while `Placed`/`Processing`.
- [ ] **81** (shared w/ Wallet) cancel restores stock, sets `cancelledAt`, reverses cashback, returns
      wallet portion.

---

## 8. Test plan

- **Supertest:** ownership + pagination (52,53,90), detail shape (54), status enum (55), merchant→
  customer visibility (56), cancel guards (83,84,94), stock restore + `cancelledAt` on cancel (81).
- **RTL:** cancel button visibility by status; detail renders snapshots + timestamps.
- Cross-check cashback/wallet reversal assertions in the
  [Wallet plan](./07-wallet-and-cashback.plan.md) (81,82).
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
