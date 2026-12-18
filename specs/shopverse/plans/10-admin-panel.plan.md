# 10 — Admin Panel

**Summary:** A single, **seeded** platform administrator who can list non-admin accounts, ban/unban
them, and remove merchants (delisting their products). A banned account cannot log in, and a banned
merchant's products disappear from the storefront.

**Role(s):** `admin` only (every endpoint is `authenticate` + `authorize('admin')`).

**Spec refs:** §1 Overview, §4.2 (admin rules), Admin addendum in [plan.md](../plan.md); interacts
with [Auth](./01-auth-and-access.plan.md) and [Merchant](./09-merchant.plan.md).

**Prerequisites:** [Auth](./01-auth-and-access.plan.md) (role model + login enforcement),
[Merchant](./09-merchant.plan.md) (products to delist).

---

## 1. Scope

**In:** admin role + account status model, idempotent admin **seed**, banned-account refusal at
login, admin APIs to list users, view detail, ban/unban, and remove merchants, plus the admin
dashboard UI.

**Out:** admin coupon interface (coupons are merchant-owned, Q15), instant per-request token
revocation (deferred — see limitation), audit-log UI (events are logged server-side), customer
removal (only merchant removal is implemented).

---

## 2. Data model (extends `models/User.js`)

- `role` enum extended to `customer | merchant | admin` (stays **immutable**); `admin` is **not**
  self-registerable (registration still accepts only `customer|merchant`).
- `status` enum `active | banned`, default `active`.
- `banReason` string ≤ 500.
- `toUserResponse` now also returns `status` and `banReason` (never secrets).

---

## 3. Admin seed (`config/seedAdmin.js`)

- Runs on server start-up from `server.js`; **idempotent** — maintains exactly **one** admin record
  and **never drops or resets data**.
- Credentials from env: `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_SECURITY_ANSWER`,
  defaulting to the platform owner. Secrets belong in `.env`; the source default is a local/demo
  fallback only. **Never overwrite `.env`.**

---

## 4. API contract (`/api/admin/*`, role `admin`)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/api/admin/users` | `?role=merchant\|customer` (optional) | 200 list of **non-admin** accounts (merchants include product counts) |
| GET | `/api/admin/users/:userId` | – | 200 `{user}` detail |
| POST | `/api/admin/users/:userId/ban` | `{reason?}` | 200 — sets `status=banned`; merchants also get products deactivated |
| POST | `/api/admin/users/:userId/unban` | – | 200 — restores `status=active` |
| DELETE | `/api/admin/users/:userId` | – | 200/204 — removes a merchant; products soft-deleted |
| GET | `/api/admin/products` | filters | 200 platform product listing (moderation view) |

---

## 5. Validation & business rules (§4.2 + addendum)

- Admin endpoints require role `admin` → `403` otherwise; missing token → `401`.
- **Ban** sets `status=banned` (+ optional reason). For a **merchant**, also set all their products
  `isActive=false` so they leave the storefront immediately.
- **Unban** restores `status=active` (merchant products **stay inactive** until re-published).
- **Remove merchant** soft-deletes their products (`isActive=false`) so historical order snapshots
  survive. Only **merchant** removal is implemented.
- **Admin accounts are never manageable targets** — ban/unban/remove on an admin → `403`.
- **Login enforcement:** `authService.login` rejects a `banned` account with `403 FORBIDDEN` and
  surfaces the ban reason.

> **Known limitation (documented, not a bug):** ban is enforced **at login time** plus product
> delisting. A token issued **before** the ban remains valid until it expires — per-request DB
> revocation was intentionally **not** added (it would require async DB lookups in `authenticate`).
> Flag this clearly; instant revocation is deferred.

**Error codes:** `FORBIDDEN` (403, non-admin or admin-target), `UNAUTHORIZED` (401),
`NOT_FOUND` (404), `VALIDATION_ERROR` (400).

---

## 6. Backend build steps

1. **`models/User.js`** — add `role:'admin'`, `status`, `banReason`; keep register validation to
   `customer|merchant`; extend `toUserResponse`.
2. **`config/seedAdmin.js`** — idempotent single-admin seed from `ADMIN_*` env; invoke from
   `server.js` (never drops/resets data).
3. **`services/authService.js`** — reject `banned` at login with `403` + reason.
4. **`services/adminService.js`** — `listUsers({role})` (non-admin only, merchant product counts),
   `getUserDetail`, `banUser(userId, reason)` (+ deactivate merchant products),
   `unbanUser(userId)`, `removeMerchant(userId)` (soft-delete products), `listProducts(filters)`.
   Guard against admin targets (`403`).
5. **`controllers/adminController.js`** + **`routes/adminRoutes.js`** — mount at `/api/admin`,
   guarded by `authenticate` + `authorize('admin')`.

---

## 7. Frontend build steps

1. **`services/adminApi.js`** — `listUsers`, `getUser`, `banUser`, `unbanUser`, `removeMerchant`,
   `listProducts`.
2. **`pages/admin/AdminDashboardPage.jsx`** — account stats, role filter, and ban/unban/remove
   actions with confirmations.
3. **`pages/admin/AdminUserDetailModal.jsx`** — per-user detail (status, ban reason, merchant product
   count) with actions.
4. **Routing:** `/admin` guarded by `ProtectedRoute allowedRoles={['admin']}` in `App.jsx`.
5. **Navigation:** admin entries in the storefront menu and `ProfileMenu`; `LoginPage` redirects
   admins to `/admin` and shows the **ban message** on a `403`.

---

## 8. Acceptance criteria (addendum-derived)

- [ ] Admin is **seeded**, idempotent, from `ADMIN_*` env; never resets data; not self-registerable.
- [ ] `GET /api/admin/users` lists non-admin accounts; merchants show product counts; `?role` filters.
- [ ] Ban sets `status=banned`; a banned account's login → `403` with the ban reason.
- [ ] Banning a merchant deactivates their products (gone from the storefront).
- [ ] Unban restores `status=active` (products stay inactive until re-published).
- [ ] Removing a merchant soft-deletes products (order history preserved).
- [ ] Ban/unban/remove targeting an admin → `403`.
- [ ] Non-admin on any `/api/admin/*` → `403`; missing token → `401`.
- [ ] Known limitation documented: pre-ban tokens valid until expiry.

---

## 9. Test plan

- **Supertest:** role guard (`403`/`401`), user list + role filter + product counts, ban→login-`403`,
  merchant ban deactivates products, unban, merchant removal soft-deletes products, admin-target
  `403`, seed idempotency.
- **RTL:** admin dashboard actions + confirmations; login ban-message + admin redirect.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
