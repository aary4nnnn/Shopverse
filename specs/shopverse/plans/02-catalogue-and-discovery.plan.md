# 02 — Catalogue & Discovery

**Summary:** The public storefront — the Home/Shop landing page, the catalogue with search,
category/price filters, sorting and pagination, and the product detail page.

**Role(s):** public (browsable without an account); personalises when a customer is logged in.

**Spec refs:** US-3 (§6), §4.3 (read side), §5.3 Catalog; ACs **21–30**; decisions Q4, Q8, G7, G8.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md) (for `optionalAuthenticate` + add-to-cart
affordances), and merchant-created products from the [Merchant plan](./09-merchant.plan.md) to have
anything to show. Reviews list on the detail page is built in the
[Reviews plan](./03-reviews-and-ratings.plan.md).

---

## 1. Scope

**In:** Home/Shop landing (hero, featured/category entry points), `GET /products` listing with
`q`/`category`/`minPrice`/`maxPrice`/`sort`/pagination, `GET /products/:id` detail, availability
labels, fallback product art.

**Out:** product **mutations** (Merchant plan), reviews CRUD (Reviews plan), add-to-cart logic
(Cart plan — this plan only renders the button + disabled state), popularity sorting (deferred, Q8).

---

## 2. Data model (read projection of `Product`)

Returned fields: `id, name, description, price, stock, category, brand, imageUrl, averageRating,
createdAt`. **Inactive products (`isActive=false`) are never returned** and `GET /products/:id` on
one returns `404`. No `salesCount` exists (Q8). A banned/removed merchant's products are hidden
(their products are deactivated — see Admin plan).

Relevant indexes (spec §7): `Product(category, price)`, `Product(averageRating desc)`,
`Product(name text, description text)` (kept for parity; substring search uses a regex, not `$text`).

---

## 3. API contract (`/api/v1/products`, public)

| Method | Path | Query / Response |
|---|---|---|
| GET | `/products` | `page`(1), `limit`(20, max 100), `q`, `category`, `minPrice`, `maxPrice`, `sort`∈{`price_asc`,`price_desc`,`rating`,`newest`} (default `newest`) → `{items[], page, limit, total}` |
| GET | `/products/:id` | product with `stock, price, brand, imageUrl, averageRating`; `404` if inactive/missing |

---

## 4. Validation & business rules

- `limit > 100` → `400`; `minPrice > maxPrice` → `400`.
- `q`: **case-insensitive substring** over **escaped** input, matching `name` and `description`
  (G7). Do **not** switch to `$text`.
- `category`: **exact** lowercase string match (G8); free-text, no governed list (Q4).
- `sort`: `price_asc`/`price_desc` by price, `rating` by `averageRating desc`, `newest` by
  `createdAt desc`. Popularity sort is out of scope (Q8).
- Availability label (`utilities/stockLabel`): `stock=0` → "Out of stock" (cannot add to cart),
  `1 ≤ stock ≤ 5` → "Only N left", else "In stock".

**Error codes:** `VALIDATION_ERROR` (400), `NOT_FOUND` (404).

---

## 5. Backend build steps

1. **`services/productService.js`** (read side)
   - `listProducts(query)`: build filter (`isActive:true`, escaped-regex `q`, exact `category`,
     price range), map `sort`, apply pagination, return `{items, page, limit, total}`.
   - `getProductById(id)`: validate id; return product or throw `404` if missing/inactive.
   - Add `utilities/escapeRegex` for safe `q` handling.
2. **`controllers/productController.js`** — `list`, `getOne`; validate query (limit cap, price
   range) and return the envelope on error.
3. **`routes/productRoutes.js`** — `GET /products`, `GET /products/:id`; mount public at
   `/api/v1/products`. (Merchant product write routes are separate — see Merchant plan.)

---

## 6. Frontend build steps

1. **`services/productApi.js`** — `listProducts(params)`, `getProduct(id)`.
   **`services/searchApi.js`** — optional trending/recent-search support.
2. **Hooks:** `useDebounce` (search box), `useProductSlice` / `useCategoryCounts` for list state and
   category chips, `useRecentSearches` (localStorage).
3. **`pages/HomePage.jsx`** (Shop landing) — hero, category entry points, featured rails that call
   `listProducts` with curated params; CTAs into `/catalogue`.
4. **`pages/CataloguePage.jsx`** — search box (debounced), `components/catalogue/FilterBar`
   (category + price range), sort control, product grid, pagination. Reflect filters in the URL
   query so results are shareable/back-button safe.
5. **`pages/ProductDetailPage.jsx`** — gallery with `ProductImage` fallback, price, availability
   label, brand, average rating, add-to-cart button (disabled when out of stock), and a slot for the
   reviews list (Reviews plan).
6. **Components:** `components/catalogue/*` (product card, filter bar), `components/home/*`
   (hero, rails). Use `ProductImage` for all product imagery.

---

## 7. Acceptance criteria

- [ ] **21** list returns name, price, image, stock status per item.
- [ ] **22** default page size 20; `limit=101` → `400`.
- [ ] **23** `category` filter returns only that category.
- [ ] **24** `minPrice`/`maxPrice` returns only items in the inclusive range.
- [ ] **25** `minPrice > maxPrice` → `400`.
- [ ] **26** `q` matches name + description case-insensitively.
- [ ] **27** `price_asc`/`price_desc`/`rating`/`newest` order correctly.
- [ ] **28** `stock=0` shows "Out of stock" and cannot be added to cart.
- [ ] **29** `1 ≤ stock ≤ 5` shows "Only N left".
- [ ] **30** deleted/inactive products never appear in listings or search, `404` on detail.

---

## 8. Test plan

- **Supertest:** pagination + limit cap (22,90), category/price filters (23,24,25), substring
  search (26), each sort (27), inactive hidden + 404 (30).
- **RTL:** out-of-stock disables the add button (28); "Only N left" renders for 1–5 (29);
  `ProductImage` fallback on broken URL.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
