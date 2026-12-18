# 07 — Wallet & Cashback

**Summary:** A per-customer cashback wallet. Earns a flat **10% of the post-coupon order total**,
credited **on delivery**; the balance can part-fund future orders; cancellation/refund reverses
cashback and returns any spent wallet portion, flooring the balance at zero via a
`shortfall_adjustment`. Every change is a signed ledger entry.

**Role(s):** `customer`.

**Spec refs:** US-9 (§6), §4.8, §5.3 Wallet; ACs **75–82**, **93**, **99**; decisions Q9, Q10, G4.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md); interacts with
[Checkout](./05-checkout-and-coupons.plan.md) (debit + pending cashback at placement) and
[Orders](./06-orders.plan.md) (credit on delivery, reversal on cancel).

---

## 1. Scope

**In:** `Wallet` + `WalletTransaction` models, `GET /wallet` (balance + paginated transactions),
cashback **pending → credited on Delivered**, wallet **debit** at checkout (spend), **reversal** on
cancel/refund, `shortfall_adjustment` when a reversal can't be fully recovered, the internal
refund-reversal service hook, and the wallet page/context.

**Out:** the checkout *apply* UI/validation (Checkout plan owns `walletAmountApplied` limits),
rate tiers/promotions (deferred), a pending-cashback breakdown read model (deferred).

---

## 2. Data model

**`models/Wallet.js`**: `customerId` (immutable, **unique**), `balance` (major units, ≥ 0),
timestamps. Index `Wallet(customerId)` unique.

**`models/WalletTransaction.js`**: `walletId` (immutable), `type` (immutable, one of
`cashback_credit | spend_debit | reversal | shortfall_adjustment`), `amount` (immutable **signed**),
`orderId` (immutable, nullable), **`createdAt` only**. Index
`WalletTransaction(walletId, createdAt desc)`.

Sign convention: `cashback_credit` positive; `spend_debit` negative; cashback **reversal** negative;
returning a spent wallet portion is a **positive reversal**; `shortfall_adjustment` negative. **No
`balanceAfter` field is persisted.**

---

## 3. API contract (`/api/v1/wallet`, customer)

| Method | Path | Query | Success |
|---|---|---|---|
| GET | `/wallet` | `page`(1), `limit`(20, max 100) | 200 `{balance, transactions[], page, limit, total}` (own only) |

- `limit > 100` → `400` (AC-99). Other wallet mutations happen **inside** checkout/order flows, not
  via public endpoints.

---

## 4. Business rules (§4.8)

- **Balance is never negative.** Use **conditional non-negative** balance updates.
- **Cashback (Q9):** flat **10% of the order total after coupon discount** (including the
  wallet-funded portion), **rounded down** to two decimals. At placement: store `cashbackAmount` as
  **pending** with `cashbackCreditedAt=null` (no balance change). On `Delivered`: credit once (add to
  balance, write a positive `cashback_credit` linked to `walletId` + `orderId`) and stamp
  `cashbackCreditedAt`. Credit is **idempotent** (don't double-credit).
- **Spend:** `walletAmountApplied` at checkout debits the balance and writes a signed `spend_debit`
  (conditional update; concurrent orders never drive the balance below zero — AC-80).
- **Reversal (cancel/refund, Q10):**
  - reverse pending/credited cashback (negative `reversal`),
  - return the spent wallet portion (positive `reversal`),
  - if reversing cashback would go below zero, **floor at zero** and record the unrecovered amount as
    a negative `shortfall_adjustment` (AC-82),
  - a second cancel reverses **nothing** again (idempotent — AC-84 in Orders plan).
- **Refund hook (AC-93):** an internal service method performs refund-driven reversal using the same
  logic as cancellation; there is **no public endpoint** in v1.

**Error codes:** `WALLET_INSUFFICIENT` (422, raised in checkout), `VALIDATION_ERROR` (400).

---

## 5. Backend build steps

1. **`models/Wallet.js`**, **`models/WalletTransaction.js`** per §2 (ensure a wallet is created with
   each customer, e.g. on registration or lazily on first access).
2. **`services/walletService.js`**
   - `getWallet(customerId, {page, limit})`: balance + paginated own transactions.
   - `debit(customerId, amount, orderId)`: conditional non-negative update + `spend_debit`.
   - `creditCashback(order)`: idempotent credit on delivery; positive `cashback_credit`; stamp
     `cashbackCreditedAt`.
   - `reverseForOrder(order)`: cashback reversal + wallet return + `shortfall_adjustment` flooring;
     idempotent per order.
   - `refundReversal(order)`: internal method reusing `reverseForOrder` (AC-93).
   - A `recordTransaction(walletId, type, amount, orderId)` helper enforcing the sign convention.
3. **`controllers/walletController.js`** — `getWallet` only (mutations are internal).
4. **`routes/walletRoutes.js`** — `GET /wallet` behind `authenticate` + `authorize('customer')`.
5. **Wire into flows:** Checkout calls `debit` + records pending cashback; Orders delivery transition
   (Merchant plan) calls `creditCashback`; Orders cancel calls `reverseForOrder`.

---

## 6. Frontend build steps

1. **`services/walletApi.js`** — `getWallet(params)`.
2. **`context/WalletContext.jsx` + `hooks/useWallet.js`** — balance + transactions, refetch after
   orders/cancellations, expose balance for the checkout wallet-apply control and the profile
   overview.
3. **`pages/WalletPage.jsx`** — current balance, paginated transaction list with **signed** major-unit
   amounts and human-readable type labels (`cashback_credit`, `spend_debit`, `reversal`,
   `shortfall_adjustment`), and a pending-cashback note where relevant.
4. **`components/` (wallet)** — balance card, transaction row (sign-aware colour), empty state.

---

## 7. Acceptance criteria

- [ ] **75** pending cashback = 10% of post-coupon total, rounded down; credited on `Delivered`,
      `cashbackCreditedAt` stamped once.
- [ ] **76** positive `cashback_credit` linked to walletId + orderId at credit time; pending causes no
      balance change; no `balanceAfter`.
- [ ] **77** `GET /wallet` returns current balance + own transactions only.
- [ ] **78** apply up to `min(balance, subtotal − discount)`; over → `422 WALLET_INSUFFICIENT`
      (shared with Checkout plan).
- [ ] **79** wallet-funded portion reduces total; order records `walletAmountApplied`/`total`.
- [ ] **80** balance never negative under concurrent orders.
- [ ] **81** cancel reverses pending/credited cashback and returns `walletAmountApplied` via positive
      reversal (with Orders plan).
- [ ] **82** reversal floors balance at zero; unrecovered amount recorded as `shortfall_adjustment`.
- [ ] **93** internal refund-reversal method exists (no public endpoint) using AC-81 logic.
- [ ] **99** `GET /wallet` honours `page`/`limit`, default 20, `limit>100` → `400`.

---

## 8. Test plan

- **Unit:** 10% round-down math; sign convention; shortfall calculation.
- **Supertest incl. concurrency:** credit-on-delivery + stamp (75,76), `GET /wallet` isolation +
  pagination (77,99), apply limits (78,79), concurrent debits never negative (80), reversal +
  shortfall on cancel (81,82), refund-reversal hook (93).
- **RTL:** signed-amount rendering; balance card; empty state.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
