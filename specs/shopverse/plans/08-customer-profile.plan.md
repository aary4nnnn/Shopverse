# 08 — Customer Profile

**Summary:** The customer account hub at `/profile`: a profile header + overview stats, edit-profile
and change-password flows, one-click **reorder** of a past order, and a **"products to review"** list
drawn from delivered orders. Customer role only.

**Role(s):** `customer` (the profile features here apply to customers only).

**Spec refs:** §11 Profile Addendum (**PR-1 … PR-6**); reuses §4.2/§5.3 Auth, Orders, Wallet,
Reviews.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md), [Orders](./06-orders.plan.md),
[Wallet](./07-wallet-and-cashback.plan.md), [Reviews](./03-reviews-and-ratings.plan.md),
[Cart](./04-cart.plan.md) (for reorder).

---

## 1. Scope

**In:** profile header (avatar/name/email/role/member-since), overview (order count + wallet
balance), edit name + avatar URL (`PATCH /auth/me`), change password
(`POST /auth/change-password`), reorder a past order into the cart with partial-failure reporting,
and a reviews tab that also lists delivered-but-unreviewed products.

**Out:** pending-cashback breakdown, sign-out-all-devices, wishlist, account deletion/data export
(all deferred by §11).

---

## 2. Data model

Extends `models/User.js` with **`avatarUrl`** (optional string, default `''`). Additive, no
migration. Everything else reads existing Order/Wallet/Review data.

---

## 3. API contract (`/api/v1/auth`, authenticated)

| Method | Path | Request | Success |
|---|---|---|---|
| PATCH | `/auth/me` | `{name?, avatarUrl?}` | 200 `{user}` |
| POST | `/auth/change-password` | `{currentPassword, newPassword}` | 200 (login-limiter rate-limited) |

Reorder and "products to review" reuse existing endpoints:
[`GET /orders/:id`](./06-orders.plan.md) + [`POST /cart/items`](./04-cart.plan.md) for reorder;
[`GET /orders?status=Delivered`](./06-orders.plan.md) minus
[`GET /reviews/mine`](./03-reviews-and-ratings.plan.md) for review eligibility.

---

## 4. Validation & business rules (§11)

- **PR-2 (edit):** `name` 2–60 chars; `avatarUrl` optional `http`/`https` URL ≤500 chars, empty
  string **clears** it. Email and role **cannot** be changed here. Validate `avatarUrl` on the
  server.
- **PR-3 (change password):** `newPassword` ≥8 chars and **must differ** from the current one. A
  **wrong current password → `400 VALIDATION_ERROR` with `field: "currentPassword"`** (deliberately
  **not** `401`, so the session is kept). Rate-limited with the **login limiter**. Verify current
  password with bcrypt; never return/log passwords or security answers.
- **PR-4 (reorder):** add the **available** items of a past order to the cart; items that can't be
  added (inactive, out of stock, removed) are **reported** to the customer, **never dropped
  silently**.
- **PR-5 (my reviews):** also list products from **delivered** orders not yet reviewed, each with a
  write-review action using the existing review endpoints (Q6 eligibility).
- **PR-6 (overview):** show order count + wallet balance; responsive + light/dark themes.

**Error codes:** `VALIDATION_ERROR` (400, incl. `field:"currentPassword"`), `UNAUTHORIZED` (401),
`RATE_LIMITED` (429).

---

## 5. Backend build steps

1. **`models/User.js`** — add `avatarUrl` (default `''`).
2. **`services/authService.js`**
   - `updateProfile(userId, {name, avatarUrl})`: validate name length + avatarUrl format/length
     (empty clears); return `toUserResponse`.
   - `changePassword(userId, {currentPassword, newPassword})`: verify current with bcrypt → wrong →
     `400` with `field:"currentPassword"`; reject reuse; hash + save the new one.
3. **`controllers/authController.js`** — add `updateMe`, `changePassword` handlers.
4. **`routes/authRoutes.js`** — `PATCH /auth/me` (authenticated), `POST /auth/change-password`
   (authenticated + **login limiter**).

> Reorder and review-eligibility logic live in `cartService`/`reviewService` already; the profile
> composes them — no new backend endpoints beyond the two above.

---

## 6. Frontend build steps

1. **Services:** reuse `authApi` (add `updateProfile`, `changePassword`), `orderApi`, `walletApi`,
   `reviewApi`, `cartApi`.
2. **Hooks:** `useReorder` (adds order items to the cart, collecting per-item success/failure),
   `useWallet` + `useAuth` for overview stats.
3. **`pages/ProfilePage.jsx`** — header (avatar or initials, name, email, role, member-since),
   overview stats, and responsive **tabs** (overview / orders / reviews / settings).
4. **`components/profile/*`**
   - profile header + overview cards (order count, wallet balance),
   - **edit-profile modal** (name + avatar URL),
   - **change-password modal** (keeps session on wrong current password; shows the
     `currentPassword` field error),
   - order-history tab with a **reorder** button (reports items that couldn't be added),
   - reviews tab with **"products to review"** (delivered − already reviewed) + write-review action.
5. Ensure light/dark theme support and 360 px responsiveness throughout.

---

## 7. Acceptance criteria (PR-1 … PR-6)

- [ ] **PR-1** header shows avatar (or initials), name, email, role, member-since.
- [ ] **PR-2** edit name (2–60) + avatar URL (http/https ≤500, empty clears) via `PATCH /auth/me`;
      email/role unchangeable.
- [ ] **PR-3** change password (≥8, must differ); wrong current → `400` `field:"currentPassword"`
      (session kept); login-limiter rate-limited.
- [ ] **PR-4** reorder adds available items; unavailable items reported, never dropped silently.
- [ ] **PR-5** reviews tab lists delivered-but-unreviewed products with a write-review action.
- [ ] **PR-6** overview shows order count + wallet balance; responsive + light/dark.

---

## 8. Test plan

- **Backend unit + Supertest:** `updateProfile` validation + avatar clearing (PR-2); `changePassword`
  wrong-current `400`/`field` + session kept + reuse rejection + rate limit (PR-3).
- **RTL:** profile edits; reorder **partial failure** reporting (PR-4); review-eligibility listing
  (PR-5); overview stats + theme/responsiveness (PR-1, PR-6).
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
