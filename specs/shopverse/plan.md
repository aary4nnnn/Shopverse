# Implementation Plan: Shopverse E-Commerce Platform

**Branch**: `main` | **Date**: 2026-11-19 | **Spec**: [spec.md](./spec.md) (APPROVED; Q1–Q15, G1–G12)

**Input**: Approved specification `specs/shopverse/spec.md` and `AGENTS.md`.

**Status**: Plan approved on 2026-11-19; foundation code exists and user stories remain pending in tasks.md. The owner subsequently approved standalone MongoDB without transactions and requested original-Shopverse model parity with matching spec/plan/tasks updates. This revision records those changes, not completion of the user stories.

## Summary

Shopverse is a two-sided MERN marketplace (customer and merchant) covering registration with security-question recovery, role-based login, merchant product and coupon management, catalogue browse/search, server-side cart, checkout and idempotent order placement, merchant fulfilment, reviews, coupons, and a 10% cashback wallet.

- **Backend**: Node.js and Express, layered `routes → controllers → services → utilities`. Controllers use try/catch (or a shared `asyncHandler`) and services throw a typed `AppError`. Global request-logging and error-handling middleware. Mongoose over the existing local standalone MongoDB; no sessions or transactions required.
- **Frontend**: Vite, React, Tailwind CSS. Mobile-first and responsive (360px and up), `ProtectedRoute` and `PublicRoute` driven by `AuthContext`/`useAuth`, context and hooks (`useCart`, `useAuth`, `useLocalStorage`, `useDebounce`).
- **Reuse**: the old project at `C:\Users\shivank.mahor\Documents\Shopverse` is the source of truth for shared model fields, defaults, validators, references, immutability, timestamps, indexes and JSON transforms. Retain the rebuild-only IdempotencyKey extension. Other reused code must still satisfy bearer JWT, no Store entity, URL images, delivered-order review eligibility and 10% post-coupon cashback on delivery. The model revision intentionally supersedes earlier rebuild persistence decisions.

## Technical Context

**Language/Version**: JavaScript (ES2022+), Node.js 20 LTS. Browser ESM via Vite. No TypeScript.

**Primary Dependencies** (approved; follow the old project's choices where they exist):
- Backend: `express`, `mongoose`, `jsonwebtoken`, `bcrypt`, `express-validator`, `winston`, `cors`, `dotenv`, `express-rate-limit`, `helmet`.
- Frontend: `react`, `react-dom`, `vite`, `tailwindcss` (with `postcss`, `autoprefixer`), `react-router-dom`, `axios`, `clsx`, `tailwind-merge`.
- Test: `vitest`, `supertest`, `mongodb-memory-server` (available for isolated database checks; no replica set required), `@testing-library/react`, `jsdom`.

**Storage**: existing standalone MongoDB at `mongodb://localhost:27017/shopverse`; Atlas works by swapping the URI. Collections: `users`, `products`, `carts`, `orders`, `coupons`, `reviews`, `wallets`, `wallettransactions`, `searchterms`, `idempotencykeys`. Addresses are embedded in User. Connection-level autoIndex/autoCreate remain disabled; ensureIndexes only adds declared indexes and fails explicitly on conflicts.

**Testing**: Vitest + Supertest for backend; Vitest + React Testing Library for frontend. **Basic-feature tests only for now** (token budget). Browser/Playwright testing is deferred; AC-92 is reported "not run". More tests are added later.

**Target Platform**: Web browser, desktop and mobile; Node/Express on Windows locally.

**Project Type**: Web application (backend + frontend).

**Performance Goals** (spec §7, Q14): search/filter under 1 s at 10,000 products; price/stock changes visible within 5 s; order status visible within 10 s; cashback visible within 5 s of delivery; 1,000 concurrent shoppers with at most 10% degradation. Measured on a seeded DB and reported as measured.

**Constraints**:
- Money uses major-unit Number values matching Shopverse; service arithmetic uses cents internally and emits two-decimal results. Cashback floors to two decimals; frontend formatting must not divide stored amounts by 100.
- Stock, global coupon usage and wallet balances use conditional updates. No multi-document transactions under the standalone adjustment; explicit compensation/error handling is future checkout work, and cross-document atomicity is not claimed.
- All authorization is server-side. Customers see only their own data; merchants only their own products, coupons and orders' lines.
- Passwords, tokens and payment details never appear in responses or logs.
- Secrets live only in `.env`, which is never overwritten or committed.

**Scale/Scope**: 9 user stories (US-1 to US-9), 10 collections, 2 roles, single currency, no payment gateway.

## Constitution / Rules Check

No constitution file exists in `Shopverse_Fa4`. The binding rules are `AGENTS.md` and the spec.

| Rule | Status | How the plan satisfies it |
|---|---|---|
| MERN with Vite and Tailwind | ✅ PASS | Stack above. |
| Read approved spec and plan before implementing | ✅ PASS | Spec approved; this plan approved. |
| Ask before installing packages | ✅ PASS | Package list approved on 2026-11-19. Any package outside the list needs fresh approval. |
| Never overwrite `.env` or reset database data | ✅ PASS | Only `.env.example` is committed. Seed and index scripts never drop data. |
| Never commit secrets | ✅ PASS | `.gitignore` covers `.env`; log redaction in WP-B1. |
| Report passed, failed and not-run honestly | ✅ PASS | Each WP's Definition of Done requires a pass/fail/not-run report. |
| Do not change requirements to hide failures | ✅ PASS | Spec gaps are recorded in §Decisions, not edited into the spec. |
| Thin controllers and layered backend | ✅ PASS | `AppError` plus `asyncHandler`; services own business rules. |
| Security by default | ✅ PASS | Helmet, JWT, role middleware, validation with unknown fields rejected, rate limit. |

**Gate result**: no violations. No Complexity Tracking entries.

## Decisions (resolved by the product owner)

1. **Build location**: fresh build in `Shopverse_Fa4`; old `Shopverse` may be reused in part or whole.
2. **Packages**: approved (list above).
3. **Database**: revised by the owner on 2026-11-19 to a simple connection to existing standalone MongoDB; no replica-set gate or transaction requirement.
4. **Testing**: basic features only; browser testing deferred.
5. **Spec gaps** (adopted defaults, not spec edits):
   - API accepts and stores imageUrl without renaming.
   - JWT lifetime is 1 hour.
   - Coupon globalUsageCount stays counted on cancellation; per-customer usage checks count qualifying historical orders consistently with that policy.
   - Store couponMerchantId and discountAmount on the order; compute merchant-specific totals from item snapshots rather than persisting discountShare.
   - Cancelled is included in the merchant order status filter.
   - Pending cashback is cashbackAmount with cashbackCreditedAt=null until Delivered, then stamp the credit time.
6. **Model alignment (owner request, 2026-11-19)**: shared models match Shopverse, including embedded addresses, securityQuestion, customerId ownership, Product brand/imageUrl/isActive/averageRating, title-case Order statuses and shippingAddress, full coupon limits/visibility, signed walletId-linked ledger entries and SearchTerm. Remove the separate Address model and unused schemaTypes helper; keep IdempotencyKey. Schema-level validation matches Shopverse; stricter request limits stay in validators.
7. **Migration boundary**: no existing records, collections or indexes are dropped or converted. Existing minor-unit values and renamed-field documents are incompatible until separately migrated. Old userId unique indexes can also block new customerId documents; review and migrate indexes separately with approval. Do not run index creation against shared data as a validation shortcut.

## Project Structure

### Documentation

```text
specs/shopverse/
├── spec.md      # Approved requirements
├── plan.md      # This file
└── tasks.md     # Execution status and remaining work
```

### Source code (repository root `Shopverse_Fa4`)

```text
backend/
├── package.json  .env.example  eslint.config.js  vitest.config.js
├── scripts/
│   ├── ensureIndexes.js        # creates and verifies spec §7 indexes (AC-91)
│   └── seedCatalogue.js        # optional demo data; never drops data
├── src/
│   ├── app.js  server.js
│   ├── config/        # env.js, db.js, logger.js, securityQuestions.js
│   ├── routes/        # auth, products, merchantProducts, merchantOrders, merchantCoupons,
│   │                  # cart, addresses, checkout, orders, reviews, wallet
│   ├── controllers/   # thin handlers, one per route group
│   ├── services/      # pricing, coupon, order, cancellation, cashback, wallet, review, auth, catalog, cart
│   ├── models/        # User (embedded addresses), Product, Cart, Order, Coupon, Review,
│   │                  # Wallet, WalletTransaction, SearchTerm, IdempotencyKey
│   ├── middleware/    # requestId, requestLogger, authenticate, requireRole, validate,
│   │                  # objectId, rateLimiter, errorHandler
│   └── utilities/     # AppError, errorCodes, asyncHandler, money, escapeRegex, pagination
└── tests/
    ├── unit/          # pricing, coupon, cashback, money
    └── integration/   # one file per route group (Supertest)

frontend/
├── package.json  vite.config.js  tailwind.config.js  postcss.config.js  eslint.config.js
├── src/
│   ├── main.jsx  App.jsx  index.css
│   ├── components/
│   │   ├── ui/        # Button, Input, Card, Modal, Badge, Spinner, ProductImage (fallback art)
│   │   ├── layout/    # Navbar, Footer, PageShell
│   │   └── routing/   # ProtectedRoute.jsx, PublicRoute.jsx
│   ├── context/       # AuthContext, CartContext, ThemeContext
│   ├── hooks/         # useAuth, useCart, useLocalStorage, useDebounce
│   ├── pages/         # auth/, customer/, merchant/, AccessDenied, NotFound
│   ├── services/      # api.js (axios + bearer interceptor) and one module per resource
│   └── utilities/     # formatMoney, stockLabel, errorMessage
└── tests/
    ├── unit/
    └── integration/
```

## Work Packages

Each work package (WP) is a unit that can become one or more tasks and be handed to one teammate. **Depends on** lists prerequisite WPs. WPs with the same prerequisites can run in parallel. **ACs** point to spec §8 acceptance criteria. "Verify" is the basic-feature test that proves it; every WP also ends with lint and test results reported as passed, failed or not run.

### Phase 0: Foundation (blocks everything)

#### WP-0.1 Repository and tooling scaffold
- **Depends on**: none. **Owner type**: any.
- **Do**: create `backend/` and `frontend/` package scaffolds, scripts (`dev`, `start`, `test`, `lint`, `build`), ESLint, Vitest config, Tailwind and PostCSS config, `.gitignore` (ignores `.env`, `node_modules`), `.env.example` (`PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, `BCRYPT_COST`, `CORS_ORIGIN`). Reuse old configs where suitable.
- **Files**: `backend/package.json`, `backend/.env.example`, `backend/eslint.config.js`, `backend/vitest.config.js`, `frontend/package.json`, `frontend/vite.config.js`, `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `.gitignore`.
- **Verify**: `npm install`, `npm run lint` and `npm test` run cleanly in both apps; `npm run build` works for the frontend.

#### WP-0.2 Backend core: config, logging, errors, app shell
- **Depends on**: WP-0.1.
- **Do**: `env.js` (validates required vars), `db.js` (simple standalone-compatible connection), `logger.js` (winston with redaction of passwords, tokens, cookies, auth request bodies), `AppError` and `errorCodes` (generic codes from spec §5.1), `asyncHandler`, `requestId` and `requestLogger` middleware, `errorHandler` (envelope `{error:{code,message,details?,requestId}}`, no stack traces), `helmet`, `cors`, JSON parser (malformed JSON returns 400 `VALIDATION_ERROR`), 404 handler, health route.
- **Files**: `backend/src/{app,server}.js`, `config/*`, `middleware/{requestId,requestLogger,errorHandler}.js`, `utilities/{AppError,errorCodes,asyncHandler}.js`.
- **ACs**: 85, 87 (partial).
- **Verify**: integration test that unknown route and malformed JSON return the envelope with `requestId`; unit test that the logger redacts a password field.

#### WP-0.3 Shared backend middleware and helpers
- **Depends on**: WP-0.2.
- **Do**: `validate` (express-validator runner that rejects unknown body fields with 400 and returns field-level `details`), `objectId` param check (invalid returns 400), `pagination` helper (default `page=1`, `limit=20`, max 100, over 100 returns 400), `money` helpers (finite non-negative major-unit checks within safe cent range, floorPercent using cents internally), `escapeRegex`.
- **Files**: `middleware/{validate,objectId}.js`, `utilities/{pagination,money,escapeRegex}.js`.
- **ACs**: 22, 90.
- **Verify**: unit tests for pagination limits, money floor rounding and regex escaping.

#### WP-0.4 Data models and indexes
- **Depends on**: WP-0.2. **Can run in parallel with WP-0.3.**
- **Do**: match Shopverse's shared Mongoose models and spec §3/§7; keep stricter §4 API limits in request validators:
  - User: unique lowercase email, immutable role, securityQuestion, private hashes, embedded addresses with street/label/type/isDefault.
  - Product: immutable indexed merchantId, major-unit price >= 0, integer stock >= 0, lowercase category, brand, imageUrl, isActive, averageRating; original text/category-price/brand/rating indexes.
  - Cart and Wallet: immutable unique customerId. Review: productId/customerId unique, no required orderId. Coupon: discountType/discountValue/minOrderValue, required dates, nullable global/per-customer limits, globalUsageCount, isVisible.
  - Order: productName/imageUrl/unitPrice snapshots, shippingAddress, couponMerchantId, discountAmount, walletAmountApplied, total, title-case status, placedAt/cancelledAt/cashbackCreditedAt. No statusHistory or per-line discountShare.
  - WalletTransaction: immutable walletId/type/signed amount/nullable orderId; createdAt only. SearchTerm: unique normalized term and count/lastSearchedAt index. Keep IdempotencyKey(customerId, key) unique as a rebuild-only extension.
- **Files**: `backend/src/models/*.js`, `backend/scripts/ensureIndexes.js`.
- **ACs**: 91.
- **Verify**: offline unit tests for original-format payloads, validation boundaries, secret removal, immutability and normalized text-index verification. Database-backed ensureIndexes verification requires a separately approved isolated database or migration; never drop shared indexes or data. No replica-set check required.

### Phase 1: Backend features (after Phase 0; most run in parallel)

#### WP-1.1 Auth (US-1)
- **Depends on**: WP-0.3, WP-0.4. **Reuse**: old `authController`, `securityQuestions`.
- **Do**: `POST /auth/register`, `/login`, `/logout`, `GET /auth/me`, `POST /auth/forgot-password`. Accept securityQuestion and hash securityAnswer/password with bcrypt; never return hashes. JWT signed with JWT_SECRET, 1 h expiry. authenticate (401 for invalid token) and requireRole (403). Login returns redirectTo (`/` or `/merchant/dashboard`). Create Wallet by customerId at customer registration with explicit failure handling. Rate limit /auth/* to 20 per 15 min per IP+email. Generic recovery response for unknown email/wrong answer. GET security questions list for registration.
- **Files**: `routes/auth.js`, `controllers/authController.js`, `services/authService.js`, `middleware/{authenticate,requireRole,rateLimiter}.js`.
- **ACs**: 1–12, 95 (and 86, 89 for auth).
- **Verify**: Supertest suite covering each AC (201 and no `passwordHash`, 409 `EMAIL_TAKEN`, 400 weak password, 400 `role=admin`, identical 401 bodies, `redirectTo`, expired token 401, logout then `/auth/me`, 429 after 20 attempts, 403 role mismatch).

#### WP-1.2 Merchant products (US-2)
- **Depends on**: WP-1.1.
- **Do**: `GET/POST /merchant/products`, `PATCH/DELETE /merchant/products/:id`. Request validation per §4.3 (imageUrl retained; http(s) only, 2048 max; optional brand). Ownership: other merchant's id returns 404. Soft delete sets isActive=false and returns 204. Merchant list includes stock, supports q and pagination.
- **Files**: `routes/merchantProducts.js`, `controllers/merchantProductController.js`, `services/productService.js`.
- **ACs**: 13–18, 20.
- **Verify**: Supertest: create 201, invalid fields 400 with `details`, cross-merchant update 404, customer 403, soft-deleted product gone from public routes.

#### WP-1.3 Public catalogue (US-3)
- **Depends on**: WP-1.2 (shares the Product service; can start against models and a seeded fixture).
- **Do**: `GET /products` (`page`, `limit`, `q` escaped case-insensitive substring on name and description, exact `category`, `minPrice`, `maxPrice` inclusive, `sort` in `price_asc|price_desc|rating|newest`, default `newest`; `minPrice > maxPrice` returns 400; returns `{items,page,limit,total}`), `GET /products/:id` (404 if inactive). Items include name, major-unit price, brand, imageUrl, stock and averageRating. Keep the original text index without changing substring search semantics. Seed script fixtures must use these fields.
- **Files**: `routes/products.js`, `controllers/productController.js`, `services/catalogService.js`, `scripts/seedCatalogue.js`.
- **ACs**: 21–27, 30.
- **Verify**: Supertest for filters, sorts, `limit=101` returns 400, deleted hidden; timing measured at 10k seeded products (reported as measured).

#### WP-1.4 Addresses
- **Depends on**: WP-1.1. **Reuse**: old `addressController`.
- **Do**: `GET/POST /addresses`, `PATCH/DELETE /addresses/:id`, own embedded User.addresses entries only (others return 404); street/label/type/isDefault fields and default-address handling. No separate Address collection.
- **Files**: `routes/addresses.js`, `controllers/addressController.js`.
- **ACs**: 47 (ownership), 88 (partial).
- **Verify**: Supertest including cross-customer 404.

#### WP-1.5 Cart (US-4)
- **Depends on**: WP-1.2.
- **Do**: `GET /cart` (current price and stock, `unavailable` flag for deleted or insufficient-stock lines, `subtotal` from available lines, `itemCount`), `POST /cart/items` (increment existing), `PATCH /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart` (204). Quantity 1 to `min(stock,99)`; over stock returns 409 `INSUFFICIENT_STOCK` with `details.available`; zero or negative returns 400; stock 0 cannot be added. No user id in any path.
- **Files**: `routes/cart.js`, `controllers/cartController.js`, `services/cartService.js`.
- **ACs**: 28 (server side), 31–39.
- **Verify**: Supertest for each AC, including price change reflected on next GET and cart identical after a second login.

#### WP-1.6 Pricing and coupons core (US-8)
- **Depends on**: WP-1.5. **Blocks WP-1.7, WP-1.8, WP-1.10.**
- **Do**: pricingService.compute(cart, couponCode, walletAmountApplied, walletBalance) returns subtotal, discountAmount, couponMerchantId, walletAmountApplied, total and cashbackAmount in major units with cent-safe arithmetic; cashback floors 10% of post-coupon total to two decimals. couponService validates the seven ordered checks in spec §4.6, including nullable globalUsageLimit and perCustomerUsageLimit. Use discountType (`percentage|fixed`), discountValue, minOrderValue and globalUsageCount. Hidden coupons remain valid manually. Cap discount at issuing merchant subtotal; wallet above min(balance, post-discount total) returns 422 WALLET_INSUFFICIENT. Per-line allocations are computed when needed, not persisted.
- **Files**: `services/{pricingService,couponService}.js`, `utilities/money.js`.
- **ACs**: 64–72, 78, 79, 97 (and 75 maths).
- **Verify**: unit tests in rule order; discount-cap, case-insensitivity, per-merchant scoping and cashback floor cases.

#### WP-1.7 Merchant coupons (Q15)
- **Depends on**: WP-1.6 (model rules) and WP-1.1.
- **Do**: `GET/POST /merchant/coupons`, `PATCH /merchant/coupons/:id` (including isActive and isVisible). Own coupons only (others return 404). Codes uppercase and unique; required dates, decimal discountValue, nullable globalUsageLimit/perCustomerUsageLimit; request validation enforces valid percentages, date order and whole-number limits.
- **Files**: `routes/merchantCoupons.js`, `controllers/merchantCouponController.js`.
- **ACs**: 96, 98.
- **Verify**: Supertest including cross-merchant 404 and customer 403.

#### WP-1.8 Checkout preview and order placement (US-5)
- **Depends on**: WP-1.4, WP-1.5, WP-1.6.
- **Do**:
  - `POST /checkout/preview`: no writes; same errors as placement; client totals ignored, `total` or `price` fields rejected with 400.
  - `POST /orders` with required `Idempotency-Key` header (missing returns 400; same key and body returns the original 201 order; different body returns 409).
  - Standalone writes with explicit compensation/error handling: re-validate cart, stock, coupon and wallet; conditional stock decrement; conditional globalUsageCount reservation plus per-customer usage check; wallet debit and negative spend_debit linked to walletId; create order with productName/imageUrl/unitPrice snapshots, shippingAddress, couponMerchantId, discountAmount, walletAmountApplied, total, status Placed and pending cashbackAmount with cashbackCreditedAt=null; save idempotency record and clear cart. No salesCount, statusHistory or discountShare persistence.
  - Errors: empty cart 422 `CART_EMPTY`; stock 409 `INSUFFICIENT_STOCK` with nothing changed; other customer's address 404; bad `paymentMethod` 400 (`cod|wallet`).
- **Files**: `routes/{checkout,orders}.js`, `controllers/{checkoutController,orderController}.js`, `services/orderService.js`.
- **ACs**: 40–51, 73, 80.
- **Verify**: Supertest for each AC; before/after comparison for preview; conditional stock/coupon/wallet concurrency checks and injected failure/compensation tests. Report cross-document guarantees as unverified until demonstrated under standalone MongoDB; do not assume transactional rollback.

#### WP-1.9 Order history, merchant fulfilment, cancel, cashback (US-6, US-9)
- **Depends on**: WP-1.8.
- **Do**:
  - Customer: `GET /orders` (own, newest first, paginated, `status` filter), `GET /orders/:id` (404 if not owned).
  - Merchant: GET /merchant/orders shows own lines plus customer name/shippingAddress, status filter including Cancelled; PATCH status moves Placed → Processing → Shipped → Delivered, otherwise 422 INVALID_STATUS_TRANSITION. Delivered credits positive cashback_credit once, linked to walletId/orderId, then stamps cashbackCreditedAt. No balanceAfter or statusHistory is persisted; UI uses current status and available lifecycle timestamps.
  - POST /orders/:id/cancel: only Placed or Processing (else 422 CANCEL_NOT_ALLOWED); restores stock, stamps cancelledAt, returns walletAmountApplied via positive reversal, reverses credited cashback via negative reversal, records negative shortfall_adjustment if needed; second cancel returns 422. Explicit failure/compensation handling is required without transactions.
  - `cashbackService.reverseForRefund(orderId)` internal method with no public route (AC-93), sharing the cancel logic.
- **Files**: `controllers/{orderController,merchantOrderController}.js`, `routes/merchantOrders.js`, `services/{cancellationService,cashbackService}.js`.
- **ACs**: 52–56, 75, 76, 81–84, 93, 94.
- **Verify**: Supertest and unit tests for each AC, including shortfall and double-cancel.

#### WP-1.10 Reviews (US-7) and wallet (US-9)
- **Depends on**: WP-1.9 (needs delivered orders and wallet transactions).
- **Do**:
  - Reviews: GET /products/:id/reviews (public, paginated, sort newest|rating_desc|rating_asc, reviewer first name only); POST requires a Delivered order containing the product, else 422 REVIEW_NOT_ELIGIBLE; duplicates 409; rating 1–5 else 400. PATCH/DELETE are owner-only. Persist customerId, not userId/orderId; create/edit/delete recompute Product.averageRating by aggregation.
  - Wallet: GET /wallet with page/limit (default 20, max 100) returns {balance, transactions, page, limit, total}. Resolve own Wallet by customerId, then ledger by walletId; signed major-unit amounts, no persisted balanceAfter.
- **Files**: `routes/{reviews,wallet}.js`, `controllers/{reviewController,walletController}.js`, `services/{reviewService,walletService}.js`.
- **ACs**: 57–63, 77, 99.
- **Verify**: Supertest for each AC.

#### WP-1.11 Cross-cutting backend checks
- **Depends on**: WP-1.1 to WP-1.10.
- **Do**: test that every error response matches the envelope with a stable `code`; test that no response body contains `passwordHash`, security answer hashes, or tokens beyond login and register; test that auth and checkout logs contain no passwords, tokens or full bodies; role-mismatch 403 and missing-token 401 across all role-restricted routes; list endpoints reject `limit` over 100.
- **ACs**: 85–90, 94 (recheck), 99.
- **Verify**: the tests themselves; failures reported honestly.

### Phase 2: Frontend (starts after WP-0.1; page work depends on the matching backend WPs)

#### WP-2.1 Frontend foundation
- **Depends on**: WP-0.1.
- **Do**: Tailwind tokens (light and dark theme via CSS variables), `ThemeContext`, UI components (`Button`, `Input` with label and linked error text, `Card`, `Modal`, `Badge`, `Spinner`, `ProductImage` with fallback art on load failure), `Navbar` and `PageShell`, `utilities/formatMoney`, `stockLabel` ("In stock" / "Out of stock" / "Only N left" when 1 to 5), `useLocalStorage`, `useDebounce`, `services/api.js` (axios base `/api/v1`, bearer interceptor, 401 handling, error-envelope parser).
- **ACs**: 19, 28, 29, 92 (layout), accessibility rule (labelled inputs).
- **Verify**: component tests for `ProductImage` fallback, `stockLabel` and `formatMoney`.

#### WP-2.2 Auth UI and routing
- **Depends on**: WP-2.1, WP-1.1.
- **Do**: `AuthContext` and `useAuth` (token in storage, `/auth/me` bootstrap, login, logout), `ProtectedRoute` (redirect to `/login`, role check, access-denied page) and `PublicRoute`, pages Login, Register (role choice and security question), Forgot password, AccessDenied. Redirect by `redirectTo`.
- **ACs**: 8, 12 (UI), US-1 flows.
- **Verify**: RTL tests: unauthenticated redirect, customer on merchant route sees access-denied, merchant login redirect.

#### WP-2.3 Customer browse and cart UI
- **Depends on**: WP-2.2, WP-1.3, WP-1.5.
- **Do**: catalogue page (search with `useDebounce`, category and price filters, sort, pagination), product detail page (stock label, reviews list), `CartContext` and `useCart`, cart page (quantity change, remove, clear, `unavailable` flags, `INSUFFICIENT_STOCK` message).
- **ACs**: 21–30, 31–39 (UI).
- **Verify**: RTL tests for out-of-stock disabled add button and "Only N left"; cart error display.

#### WP-2.4 Checkout, orders and wallet UI
- **Depends on**: WP-2.3, WP-1.4, WP-1.8, WP-1.9, WP-1.10.
- **Do**: embedded-address form (street/label/type/isDefault), checkout (cod|wallet, walletAmountApplied, coupon rejection beside input, preview discountAmount/total, generated Idempotency-Key), orders/detail with current status and lifecycle timestamps (no full history), review form, wallet page with signed major-unit amounts, cancel button when Placed or Processing.
- **ACs**: 40–56, 64–74 (UI part of 74), 75–84 (UI), US-6, US-7, US-9 flows.
- **Verify**: RTL tests for coupon error text beside the input and checkout preview rendering.

#### WP-2.5 Merchant UI
- **Depends on**: WP-2.2, WP-1.2, WP-1.7, WP-1.9.
- **Do**: merchant dashboard, product list/form (name, description, major-unit price, stock, category, optional brand/imageUrl), soft-delete via isActive, orders list (own items, customer name/shippingAddress, title-case next-status buttons), coupons list/form (discountType/discountValue, minOrderValue, required dates, nullable global/per-customer limits, isActive/isVisible).
- **ACs**: 13–20 (UI), 96, 98 (UI), US-2 flows.
- **Verify**: RTL test that the status update offers only forward transitions.

### Phase 3: Hardening and handoff

#### WP-3.1 Responsive and accessibility pass
- **Depends on**: WP-2.3 to WP-2.5.
- **Do**: review each page at 360px (Tailwind `sm/md/lg`), labelled inputs and field-linked errors. Browser or Playwright check is **deferred**.
- **ACs**: 92 (reported **not run**), accessibility NFR.

#### WP-3.2 Performance check
- **Depends on**: WP-1.3.
- **Do**: seed 10,000 products with `seedCatalogue.js`, time `GET /products` search and filters, and run a basic concurrent load against catalogue and cart (best effort). Report the measured numbers; do not claim the 1,000-shopper target unless measured.
- **ACs**: Q14 NFRs.

#### WP-3.3 Final verification and report
- **Depends on**: all WPs.
- **Do**: run backend and frontend lint, tests and build; fill the traceability table below with passed, failed or not-run per AC; list any open defects.

## Dependency overview

```text
WP-0.1 → WP-0.2 → WP-0.3 ─┐
                 └ WP-0.4 ─┴→ WP-1.1 → WP-1.2 → WP-1.3
                              │          └→ WP-1.5 → WP-1.6 → WP-1.7
                              └→ WP-1.4 ───────────────┴→ WP-1.8 → WP-1.9 → WP-1.10 → WP-1.11
WP-0.1 → WP-2.1 → WP-2.2 → WP-2.3 → WP-2.4
                       └→ WP-2.5
WP-2.x → WP-3.1 ; WP-1.3 → WP-3.2 ; all → WP-3.3
```

**Parallel lanes for teammates**: after Phase 0, one person can take auth then merchant products and catalogue (WP-1.1 to 1.3), another cart, pricing and coupons (WP-1.5 to 1.7), another orders and fulfilment (WP-1.8, 1.9), while the frontend lane (WP-2.1, 2.2) starts in parallel against the spec contract.

## Acceptance criteria traceability

Status column is filled during WP-3.3 as **passed**, **failed** or **not run**.

| ACs | Covered by | Test type | Status |
|---|---|---|---|
| 1–12 | WP-1.1, WP-2.2 | Supertest; RTL for AC-12 UI | pending |
| 13–20 | WP-1.2, WP-2.1, WP-2.5 | Supertest; RTL for AC-19 | pending |
| 21–30 | WP-1.3, WP-2.1, WP-2.3 | Supertest; RTL for 28, 29 | pending |
| 31–39 | WP-1.5, WP-2.3 | Supertest | pending |
| 40–51 | WP-1.8, WP-2.4 | Supertest incl. concurrency and idempotency | pending |
| 52–56 | WP-1.9, WP-2.4 | Supertest | pending |
| 57–63 | WP-1.10, WP-2.4 | Supertest | pending |
| 64–74 | WP-1.6, WP-1.7, WP-1.8, WP-2.4 | Unit; Supertest; RTL for 74 | pending |
| 75–84 | WP-1.6, WP-1.8, WP-1.9, WP-1.10 | Unit; Supertest incl. concurrency | pending |
| 85–90 | WP-0.2, WP-1.11 | Supertest and log capture | pending |
| 91 | WP-0.4 | `ensureIndexes` test | **not run** for revised live indexes; offline verifier tests passed |
| 92 | WP-3.1 | Browser check deferred | **not run** |
| 93 | WP-1.9 | Unit test | pending |
| 94 | WP-1.9 | Supertest | pending |
| 95–99 | WP-1.1, WP-1.7, WP-1.10 | Supertest | pending |

## Definition of Done (every WP)

- Code follows the layering and error-envelope rules; no secrets committed; `.env` untouched.
- Money is major-unit Number storage matching Shopverse; service calculations are cent-safe and API business rules remain enforced.
- The WP's Verify tests exist, lint passes, and the result is reported as passed, failed or not run with real output.
- No spec requirement was changed to make a test pass.
- Any new package outside the approved list was approved first.

## Risks and notes

- **Standalone integrity**: no replica-set gate or transactions. Conditional single-document updates do not prove all-or-nothing checkout, idempotency or cashback delivery; future service work must handle partial writes explicitly and report unresolved concurrency gaps.
- **Existing-data/index drift**: alignment does not migrate earlier minor-unit records, userId-based indexes or separate addresses. Do not run index creation on shared data or remove old indexes without a separately approved migration.
- **Reuse drift**: model parity is intentional; bearer auth, delivered-order review eligibility, substring search and 10% post-coupon cashback remain rebuild behavior.
- **Deferred testing**: only basic-feature tests are in scope now. Browser tests (AC-92) and deeper coverage are later work.

## Model-alignment verification (2026-11-19)

- All nine shared model contracts were compared directly with Shopverse offline: paths/nested schemas, field options, validators, index declarations, timestamps, strictness and JSON secret/version removal match.
- Passed: 15 backend tests in models/ensureIndexes/money, 1 frontend money-format test, backend/frontend lint and frontend production build.
- Not run: revised live-database index checks (T019/AC-91), full suites, browser tests and future user-story flows. No database or environment changes, package installs or service restarts were performed.
- The rebuild-only IdempotencyKey remains. SearchTerm is model-only; no trending-search endpoint/UI was added.

## Profile page addendum (spec §11, approved 2026-11-19)

- **Backend (WP-1.12)**: `User.avatarUrl` (optional, default `''`). `authService.updateProfile` validates name and avatarUrl and returns the user response; `authService.changePassword` verifies the current password with bcrypt, rejects reuse, and hashes the new one. Routes: `PATCH /api/auth/me` and `POST /api/auth/change-password` (both authenticated; change-password uses `loginLimiter`). No new packages.
- **Frontend (WP-2.6)**: profile header, overview stats (orders, wallet balance), responsive tabs, edit-profile and change-password modals in `frontend/src/components/profile/`; reorder button in the order history tab via `CartContext.addItem`; "products to review" section in the reviews tab using `GET /orders?status=Delivered` minus `GET /reviews/mine`.
- **Verify**: backend unit and integration tests for the new service functions and routes; frontend tests for profile edits, reorder partial failures and review eligibility listing; backend/frontend lint and frontend production build. Results are recorded in tasks.md.
- **Deferred**: pending-cashback breakdown on the wallet tab (needs a dedicated read model), browser tests.


## Admin role and moderation addendum (spec §1/§4.2, approved 2026-11-19)

- **Role model (WP-1.13)**: extend `User.role` enum to `customer|merchant|admin` (role stays immutable); add `status` (`active|banned`, default `active`) and `banReason` (string, max 500). `admin` is **not** self-registerable — registration validation still accepts only `customer|merchant`. A single admin account is **seeded on server start-up** (`backend/src/config/seedAdmin.js`, idempotent, invoked from `server.js`) using `ADMIN_NAME`/`ADMIN_EMAIL`/`ADMIN_PASSWORD`/`ADMIN_SECURITY_ANSWER` env vars that default to the platform owner (Aryan Chauhan). The seed never drops or resets data and only maintains the one admin record. Secrets belong in `.env`; the source default is a local/demo fallback only.
- **Auth enforcement**: `authService.login` rejects a `banned` account with `403 FORBIDDEN` and surfaces the ban reason; `toUserResponse` now includes `status` and `banReason`. Ban is enforced **at login time** (a banned user cannot obtain a fresh token) plus product delisting; per-request DB revocation was intentionally **not** added because it would require async DB lookups in `authenticate` and broke the mocked-token test suite — a still-valid token remains usable until expiry. Flagged as a known limitation.
- **Admin API (WP-1.13)**: new layer `services/adminService.js`, `controllers/adminController.js`, `routes/adminRoutes.js`, mounted at `/api/admin` and guarded by `authenticate` + `authorize('admin')`:
  - `GET /api/admin/users` (optional `?role=merchant|customer`; lists non-admin accounts, with merchant product counts).
  - `POST /api/admin/users/:userId/ban` (optional reason) — sets `status=banned`; for merchants also deactivates all their products (`isActive=false`) so they leave the storefront immediately.
  - `POST /api/admin/users/:userId/unban` — restores `status=active` (merchant products stay inactive until re-published).
  - `DELETE /api/admin/users/:userId` — removes a merchant; products are soft-deleted (`isActive=false`) so historical order snapshots survive.
  - Admin accounts are never manageable targets (ban/unban/remove refuse with `403`).
- **Frontend (WP-2.7)**: `services/adminApi.js`; `pages/admin/AdminDashboardPage.jsx` (account stats, role filter, ban/unban/remove actions); `/admin` route guarded by `ProtectedRoute allowedRoles={['admin']}` in `App.jsx`; admin nav entries in the storefront menu and `ProfileMenu`; `LoginPage` redirects admins to `/admin` and shows the ban message on a `403`.
- **Verify**: backend suite **278/278 passed** (one `authService` unit expectation updated for the new `status`/`banReason` fields); edited/new frontend files lint clean. Not run: dedicated admin-endpoint integration tests and admin UI RTL tests (follow-up), browser tests.
- **Deferred**: instant token revocation for banned accounts (needs an auth-layer DB/denylist check and test-suite rework), admin audit-log UI (audit events are already logged server-side), customer-removal flow (only merchant removal is implemented).


