# 03 — Reviews & Ratings

**Summary:** Customers who received a **delivered** order containing a product can write, edit, and
delete exactly one review for it; the product's average rating is recomputed on every change.

**Role(s):** public (read reviews), `customer` (write/edit/delete own).

**Spec refs:** US-7 (§6), §4.7, §5.3 Reviews; ACs **57–63**; decision Q6, gap G1.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md), products exist
([Catalogue](./02-catalogue-and-discovery.plan.md) / [Merchant](./09-merchant.plan.md)), and
**delivered orders** exist ([Orders](./06-orders.plan.md)) to establish eligibility.

---

## 1. Scope

**In:** list a product's reviews (paginated, sortable), create one review per customer per product
(eligibility = delivered order containing it), edit/delete own review, recompute
`Product.averageRating`, plus the customer-facing review form/list UI and the "products to review"
hook used by the [Profile plan](./08-customer-profile.plan.md).

**Out:** review image uploads (deferred), merchant replies, helpfulness voting.

---

## 2. Data model (`models/Review.js`)

| Field | Rules |
|---|---|
| `productId` | ref Product |
| `customerId` | ref User, **immutable** |
| `rating` | integer 1–5 |
| `comment` | 0–2000 chars |
| timestamps | `createdAt`, `updatedAt` |

- **Unique** on `(productId, customerId)` → second review attempt conflicts.
- Index `Review(productId)` for listing.
- Eligibility is **derived by querying delivered orders**, not stored (no persisted `orderId`).
- No `ratingCount` persisted; `averageRating` is recomputed from Review docs.

---

## 3. API contract

| Method | Path | Auth | Request | Success |
|---|---|---|---|---|
| GET | `/products/:id/reviews` | public | `page`, `limit`, `sort`∈{`newest`,`rating_desc`,`rating_asc`} | 200 paginated, reviewer **first name only** |
| POST | `/products/:id/reviews` | customer | `{rating, comment?}` | 201 `{review}` |
| PATCH | `/reviews/:id` | owner | `{rating?, comment?}` | 200 `{review}` |
| DELETE | `/reviews/:id` | owner | – | 204 |

---

## 4. Validation & business rules (§4.7)

- `rating` integer 1–5 (0 or 6 → `400`).
- **Eligibility (Q6, G1):** a review requires a **Delivered** order for this customer that contains
  the product. A placed/processing/shipped **or cancelled** order does **not** qualify →
  `422 REVIEW_NOT_ELIGIBLE` (a business rule, not a role error).
- One review per (product, customer); a second create → `409`.
- Editing/deleting a review you don't own → `404` (ownership masked as not-found).
- Every create/edit/delete **recomputes** `Product.averageRating` from remaining Review docs.
- List exposes reviewer **first name only** (no full identity).

**Error codes:** `REVIEW_NOT_ELIGIBLE` (422), `CONFLICT` (409), `VALIDATION_ERROR` (400),
`NOT_FOUND` (404).

---

## 5. Backend build steps

1. **`models/Review.js`** — schema + unique compound index per §2.
2. **`services/reviewService.js`**
   - `listForProduct(productId, query)`: paginate + sort; project reviewer first name.
   - `createReview(customerId, productId, {rating, comment})`: verify eligibility by querying the
     customer's **Delivered** orders for `items.productId == productId`; enforce uniqueness
     (catch duplicate → `409`); create; **recompute** averageRating.
   - `updateReview(customerId, reviewId, patch)` / `deleteReview(customerId, reviewId)`: load +
     ownership check (`404` if not owner); mutate; **recompute** averageRating.
   - `listReviewableProducts(customerId)`: delivered-order products **minus** already-reviewed —
     used by the Profile "products to review" tab (PR-5).
   - Helper `recomputeAverageRating(productId)`.
3. **`controllers/reviewController.js`** — handlers for list/create/update/delete.
4. **Routes:** `routes/reviewRoutes.js` (nested `/products/:id/reviews` + `/reviews/:id`) and
   `routes/myReviewRoutes.js` (`GET /reviews/mine` for the profile tab). Mount under `/api/v1`.

---

## 6. Frontend build steps

1. **`services/reviewApi.js`** — `listReviews(productId, params)`, `createReview`, `updateReview`,
   `deleteReview`, `listMyReviews`.
2. **`components/reviews/*`** — review list (sort control, pagination), star-rating input, review
   form (create/edit), delete confirm.
3. **Product detail integration** — render the reviews list + "write a review" affordance on
   [ProductDetailPage](./02-catalogue-and-discovery.plan.md); surface `REVIEW_NOT_ELIGIBLE` clearly.
4. **Profile integration** — the "products to review" section in the profile reviews tab uses
   `listReviewableProducts` (see [Profile plan](./08-customer-profile.plan.md)).

---

## 7. Acceptance criteria

- [ ] **57** no order for product → create → `422 REVIEW_NOT_ELIGIBLE`.
- [ ] **58** placed-but-not-delivered (and cancelled) → `422 REVIEW_NOT_ELIGIBLE`.
- [ ] **59** delivered order → one review, rating 1–5; 0 or 6 → `400`.
- [ ] **60** second review same (customer, product) → `409`.
- [ ] **61** owner edit updates review and recomputes averageRating.
- [ ] **62** edit/delete another customer's review → `404`.
- [ ] **63** delete recomputes averageRating.

---

## 8. Test plan

- **Supertest:** eligibility matrix (57,58,59), duplicate (60), ownership `404` (62),
  averageRating recompute after create/edit/delete (61,63), list shows first name only.
- **RTL:** review form validation + ineligible message; "products to review" listing.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
