# Shopverse — Per-Feature Build Plans

This folder breaks the approved Shopverse requirements into **one build plan per feature domain**.
Each plan is a **greenfield, step-by-step build guide**: an implementer can pick up a single file
and build that feature end-to-end (data model → backend → frontend → tests) without reading the
whole spec first.

> Source of truth: [spec.md](../spec.md) (requirements + acceptance criteria), [plan.md](../plan.md)
> (work packages), [tasks.md](../tasks.md) (status). If a plan here ever disagrees with `spec.md`,
> **the spec wins** — update the plan, never the requirement (see [AGENTS.md](../../../AGENTS.md)).

---

## How to use these plans

1. Read this README once — it holds the **shared foundations** every feature depends on
   (stack, layering, error envelope, money, auth, cross-cutting rules). Feature plans do **not**
   repeat it.
2. Build **Phase 0 (Foundation)** below before any feature plan.
3. Pick a feature plan, follow its steps top to bottom, and tick its acceptance criteria.
4. Respect the **build order** — later plans assume earlier ones exist.

---

## Feature plans

| # | Plan | Covers | Role |
|---|---|---|---|
| 01 | [Auth & Access Control](./01-auth-and-access.plan.md) | Register, login, logout, `/me`, forgot-password, JWT, role routing, rate limiting | all |
| 02 | [Catalogue & Discovery](./02-catalogue-and-discovery.plan.md) | Home/Shop landing, browse, search, filter, sort, product detail | public |
| 03 | [Reviews & Ratings](./03-reviews-and-ratings.plan.md) | Delivered-order review eligibility, CRUD, average rating | customer |
| 04 | [Cart](./04-cart.plan.md) | Server-side cart, quantities, totals, persistence, unavailable flags | customer |
| 05 | [Checkout & Coupons](./05-checkout-and-coupons.plan.md) | Preview, place order, idempotency, address snapshot, coupon + wallet application | customer |
| 06 | [Orders](./06-orders.plan.md) | Order history, detail, cancellation, status lifecycle | customer |
| 07 | [Wallet & Cashback](./07-wallet-and-cashback.plan.md) | Wallet balance, 10% cashback on delivery, reversal, shortfall ledger | customer |
| 08 | [Customer Profile](./08-customer-profile.plan.md) | Profile header/overview, edit profile, change password, reorder, my-reviews | customer |
| 09 | [Merchant](./09-merchant.plan.md) | Dashboard, product CRUD, coupon management, order fulfilment | merchant |
| 10 | [Admin Panel](./10-admin-panel.plan.md) | Admin seed, user list, ban/unban, merchant removal | admin |

---

## Shared foundations (read once)

### Tech stack

- **Backend:** Node.js + Express, MongoDB via Mongoose (standalone instance — **no replica set,
  no multi-document transactions**; see "Data integrity" below). Auth: bearer JWT. Password/answer
  hashing: bcrypt. Tests: Vitest + Supertest.
- **Frontend:** React + Vite, React Router, Tailwind CSS (light/dark via CSS variables), axios.
  Tests: Vitest + React Testing Library (RTL).
- **API base path:** `/api/v1`. **Money:** major currency units as `Number` (e.g. `19.95`).

### Repository layout

```text
backend/src/
├── app.js  server.js
├── config/        env.js, db.js, logger.js, securityQuestions.js, seedAdmin.js
├── routes/        one file per resource group
├── controllers/   thin request handlers, one per route group
├── services/      all business rules live here
├── models/        Mongoose schemas
├── middleware/    authenticate, optionalAuthenticate, authorize, rateLimiter,
│                  requestLogger, errorHandler
└── utilities/     AppError, asyncHandler, hash, jwt, pagination

frontend/src/
├── main.jsx  App.jsx  index.css
├── components/    ui/ layout/ routing/ + one folder per feature (cart, catalogue, orders, …)
├── context/       AuthContext, CartContext, WalletContext, ThemeContext, ToastContext
├── hooks/         useAuth, useCart, useWallet, useDebounce, useLocalStorage, …
├── pages/         top-level route components (+ admin/, merchant/ subfolders)
├── services/      apiClient.js (axios + bearer) + one <resource>Api.js per domain
└── utilities/     formatMoney, stockLabel, cn, …
```

### API path conventions (spec contract vs reference implementation)

The spec §5 documents the base path as **`/api/v1`** with merchant operations under **`/merchant/*`**.
The **reference implementation already in this repo** diverges, so be aware of both:

| Area | Spec §5 contract | Reference implementation (this repo) |
|---|---|---|
| Base path | `/api/v1` | `/api` (no `/v1`) |
| Merchant products | `/merchant/products` | `/api/products/mine`, `POST\|PATCH\|DELETE /api/products` |
| Merchant coupons | `/merchant/coupons` | `/api/coupons/mine`, `POST\|PATCH\|DELETE /api/coupons` |
| Merchant orders | `/merchant/orders`, `/merchant/orders/:id/status` | `/api/orders/merchant`, `/api/orders/:id/status` |
| My reviews | `/reviews/mine` | `/api/reviews/mine` |
| Admin | `/admin/*` | `/api/admin/*` |

The feature plans quote the **spec §5 contract** (greenfield target). If you build **into this repo**,
map them to the reference-implementation column and keep one convention consistently. The
**business rules, validation, status codes, and error envelope are identical** regardless of the path
prefix.

### Backend layering (follow for every feature)

`route → middleware (authenticate / authorize / validate) → controller → service → model`

1. **Model** (`models/`): schema, validators, defaults, immutability, indexes, timestamps,
   and JSON transform that strips `passwordHash`, `securityAnswerHash`, `__v`.
2. **Service** (`services/`): **all** business rules, ownership checks, and cent-safe math.
   Throws `AppError` with a stable code. Services never touch `req`/`res`.
3. **Controller** (`controllers/`): parse/validate input, call the service, shape the HTTP
   response. Wrap with `asyncHandler`. No business logic.
4. **Route** (`routes/`): wire path → middleware → controller. Mount in `app.js`.

### Frontend layering (follow for every feature)

`apiClient.js (axios base + bearer interceptor + 401/envelope handling) → <resource>Api.js →
context/hook → page/component`

- Never call axios directly from a component — go through a `services/*Api.js` module.
- Shared state (auth, cart, wallet, theme, toasts) lives in a **context + hook** pair.
- Pages compose feature components from `components/<feature>/` and `components/ui/`.

### Error envelope (every endpoint)

```json
{ "error": { "code": "COUPON_MIN_NOT_MET", "message": "…", "details": { }, "requestId": "req_…" } }
```

- `code` is stable and machine-readable; `message` is human-readable and **never** contains
  stack traces, SQL, secrets, or payment data. `details` is optional and non-sensitive.
- Generic codes: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403),
  `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500).
- Domain codes (e.g. `COUPON_EXPIRED`, `INSUFFICIENT_STOCK`, `WALLET_INSUFFICIENT`) are named in
  the relevant feature plan.

### Status code conventions

| Code | Use |
|---|---|
| 200 / 201 / 204 | read-update / create / delete-logout |
| 400 | malformed JSON, schema/validation failure, unknown field |
| 401 | missing/invalid/expired token |
| 403 | authenticated but **wrong role** only |
| 404 | not found **or not owned** (avoids leaking existence) |
| 409 | duplicate email/review, insufficient stock, idempotency-key reuse w/ different body |
| 422 | **business-rule** rejection (coupon rejected, wallet insufficient, cart empty, cancel not allowed) |
| 429 | auth rate limit |
| 500 | unexpected (generic message only) |

> **403 vs 422:** a *role* mismatch is `403`; a *business rule* failure is `422`.
> **404 vs 403 for ownership:** accessing another user's resource by id returns `404`, not `403`.

### Money & cent-safe math

- Store and transmit money as **major-unit `Number`** (`19.95` means 19.95).
- Do arithmetic in integer cents inside services, then round to two decimals.
- **Cashback rounds *down*** to two decimals. Discounts are capped so totals never go negative.
- Frontend formats with `utilities/formatMoney`; never recompute authoritative totals client-side.

### Auth model

- Bearer **JWT** in `Authorization: Bearer <token>`; time-limited; **no** refresh rotation; **no**
  cookies (so no CSRF). A new token is issued at each login.
- `authenticate` middleware verifies the token → `401` on missing/invalid/expired.
- `authorize('role')` middleware enforces role → `403` on mismatch.
- `optionalAuthenticate` attaches the user if a token is present but never rejects (for public
  catalogue endpoints that personalise when logged in).
- Password recovery uses the registered **security question** (no email flow in v1).
- A **banned** account is refused at login (`403`); tokens issued before a ban remain valid until
  expiry (known limitation — see the Admin plan).

### Cross-cutting rules (apply to every feature)

- **Server-side everything:** all authn/authz and all business rules (stock, pricing, ownership,
  coupon, wallet) validated on the backend before persistence.
- **Ownership isolation:** customers touch only their own cart/orders/reviews/profile/wallet/
  addresses; merchants touch only their own products/coupons/orders-lines.
- **Validation:** JSON only; trim strings; reject unknown fields with `400`; validate ids are
  well-formed before lookup.
- **Pagination:** list endpoints take `page` (default 1) and `limit` (default 20, **max 100** →
  `400` above). Catalogue and order lists are paginated and indexed.
- **Security/logging:** bcrypt hashing; never return or log `passwordHash`, tokens, security
  answers, or full auth/checkout bodies; structured logs carry a `requestId`; helmet-style headers;
  rate-limit `/auth/*` (20 req / 15 min per IP+email).
- **Responsive & accessible:** usable at 360 px; Tailwind `sm/md/lg`; labelled inputs with
  field-linked error text; light/dark themes.

### Data integrity (standalone MongoDB — important)

There is **no replica set and no multi-document transaction**. Use **conditional single-document
updates** (e.g. decrement stock only `where stock >= qty`, debit wallet only `where balance >= amt`,
reserve coupon usage conditionally). Cross-document atomicity is **not** guaranteed: implement
explicit **compensation** for partial failures (e.g. restore stock if a later step fails) and report
residual concurrency gaps honestly. Do **not** claim transactional checkout.

---

## Phase 0 — Foundation (build before any feature plan)

These are prerequisites shared by all features. Build and smoke-test them first.

**Backend**
- `config/env.js` (typed env access; never overwrite `.env`), `config/db.js`
  (`autoIndex:false`/`autoCreate:false`), `config/logger.js` (structured + `requestId`).
- `utilities/`: `AppError` (code + status + details), `asyncHandler`, `hash` (bcrypt wrappers),
  `jwt` (sign/verify), `pagination` (parse `page`/`limit`, enforce max 100).
- `middleware/`: `requestLogger` (+ requestId), `authenticate`, `optionalAuthenticate`,
  `authorize`, `rateLimiter`, `errorHandler` (emits the §5.1 envelope).
- `app.js` (helmet, json parser, routes, error handler) + `server.js` (connect DB, seed admin,
  listen).
- `scripts/ensureIndexes.js` to create/verify the spec §7 indexes.

**Frontend**
- `services/apiClient.js` (axios base `/api/v1`, bearer interceptor from stored token, 401 →
  clear session, error-envelope parser → friendly message).
- `context/ThemeContext` + `useTheme`, `context/ToastContext` + `useToast`.
- `components/ui/` primitives: `Button`, `Input` (label + linked error), `Card`, `Modal`, `Badge`,
  `Spinner`, `ProductImage` (fallback art on load error).
- `components/layout/` shell (navbar, footer) and `components/routing/`
  `ProtectedRoute`/`PublicRoute`.
- `utilities/`: `formatMoney`, `stockLabel` ("In stock" / "Out of stock" / "Only N left" for
  1–5), `cn`.
- Routing skeleton in `App.jsx`.

---

## Build order (dependency graph)

```text
Phase 0 Foundation
   └─ 01 Auth & Access ──┬─ 02 Catalogue & Discovery ─┬─ 03 Reviews
                         │                            └─ 04 Cart ─ 05 Checkout & Coupons ─ 06 Orders ─ 07 Wallet
                         ├─ 09 Merchant (products feed the catalogue; coupons/orders feed checkout/fulfilment)
                         ├─ 08 Customer Profile (needs auth, orders, wallet, reviews)
                         └─ 10 Admin Panel (needs auth + products + users)
```

Practical sequence: **00 → 01 → 09 (products) → 02 → 04 → 05 → 06 → 07 → 03 → 08 → 10**.
Coupon *management* lives in plan 09; coupon *application* lives in plan 05.

---

## Definition of Done (every feature plan)

- Follows the layering, error-envelope, ownership, and money rules above.
- All the plan's **acceptance criteria** (spec §8) pass.
- The plan's **Verify** tests exist and pass (unit + Supertest backend, RTL frontend).
- Lint passes on touched files; frontend build succeeds.
- No secret committed; `.env` untouched; no requirement weakened to make a test pass.
- Results reported honestly as passed / failed / not-run.
