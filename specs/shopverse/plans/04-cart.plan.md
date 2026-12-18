# 04 — Cart

**Summary:** A server-side, per-customer cart that survives logout and works across devices.
Add/increment, change quantity, remove, and clear lines; totals and stock are always recomputed by
the backend.

**Role(s):** `customer` only. The cart is derived from the session — there is **no** user-id
parameter, so one customer can never read or modify another's cart.

**Spec refs:** US-4 (§6), §4.4, §5.3 Cart; ACs **31–39**.

**Prerequisites:** [Auth](./01-auth-and-access.plan.md) and products
([Catalogue](./02-catalogue-and-discovery.plan.md) / [Merchant](./09-merchant.plan.md)).

---

## 1. Scope

**In:** `GET /cart` (with live price/stock + `unavailable` flags), add/increment item, set line
quantity, remove line, clear cart; server-computed `subtotal` and `itemCount`; persistence across
sessions/devices; the `CartContext`/`useCart` frontend state + cart page.

**Out:** checkout/order placement ([Checkout plan](./05-checkout-and-coupons.plan.md)), coupons,
wallet, saved-for-later/wishlist.

---

## 2. Data model (`models/Cart.js`)

| Field | Rules |
|---|---|
| `customerId` | ref User, **immutable**, **unique** (one cart per customer) |
| `items[]` | `{ productId, quantity }` |
| timestamps | `createdAt`, `updatedAt` |

- Index `Cart(customerId)` unique.
- `GET /cart` **joins current product data** at read time to return price, stock, and an
  `unavailable` flag; it does not store price/stock on the line.

---

## 3. API contract (`/api/v1/cart`, customer)

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/cart` | – | 200 `{items[], subtotal, itemCount}` — each item has current price + stock; deleted/out-of-stock lines flagged `unavailable` |
| POST | `/cart/items` | `{productId, quantity}` | 200 `{cart}` (creates or increments) |
| PATCH | `/cart/items/:productId` | `{quantity}` | 200 `{cart}` |
| DELETE | `/cart/items/:productId` | – | 200 `{cart}` |
| DELETE | `/cart` | – | 204 |

---

## 4. Validation & business rules (§4.4)

- `quantity` integer, `1 ≤ quantity ≤ min(stock, 99)` (per-line cap 99).
- Adding an existing product **increments** the line (no duplicate line); the resulting quantity must
  still satisfy the rule above.
- A product with `stock = 0` cannot be added; inactive/deleted products cannot be added.
- Quantity above available stock → `409 INSUFFICIENT_STOCK` with `details.available`.
- `quantity ≤ 0` → `400`; removal uses `DELETE`, not quantity 0.
- `subtotal = Σ(unitPrice × quantity)` over **available** lines, computed **server-side** and
  reflecting current prices on the next `GET /cart`.
- A line whose product was deleted, or whose stock dropped below the line quantity, is flagged
  `unavailable` (kept, not silently removed — checkout re-validates).

**Error codes:** `INSUFFICIENT_STOCK` (409), `VALIDATION_ERROR` (400), `NOT_FOUND` (404).

---

## 5. Backend build steps

1. **`models/Cart.js`** — schema + unique `customerId` index.
2. **`services/cartService.js`**
   - `getCart(customerId)`: load/create cart; join product data; compute `subtotal`, `itemCount`,
     per-line `unavailable`; skip unavailable lines from subtotal.
   - `addItem(customerId, productId, quantity)`: validate product active + stock; increment or add;
     enforce `min(stock, 99)`; `409` on over-stock.
   - `setQuantity(customerId, productId, quantity)`: validate range + stock.
   - `removeItem(customerId, productId)` / `clearCart(customerId)`.
3. **`controllers/cartController.js`** — thin handlers; derive `customerId` from `req.user`
   (never from the request body/params).
4. **`routes/cartRoutes.js`** — all routes behind `authenticate` + `authorize('customer')`; mount
   `/api/v1/cart`.

---

## 6. Frontend build steps

1. **`services/cartApi.js`** — `getCart`, `addItem`, `setQuantity`, `removeItem`, `clearCart`.
2. **`context/CartContext.jsx` + `hooks/useCart.js`** — hold cart state + `itemCount` (drives the
   navbar badge), expose `addItem`/`setQuantity`/`removeItem`/`clear`, refetch on login, clear on
   logout. Surface `INSUFFICIENT_STOCK` messages.
3. **`pages/CartPage.jsx`** — line list with quantity steppers, remove, clear-cart, `unavailable`
   badges, server `subtotal`, and a checkout CTA. Disable checkout when the cart is empty or only
   has unavailable lines.
4. **`components/cart/*`** — cart line row, quantity stepper, empty-cart state; the add-to-cart
   button on catalogue/detail calls `useCart.addItem`.

---

## 7. Acceptance criteria

- [ ] **31** add with `quantity ≤ stock` → `200` + updated cart.
- [ ] **32** add/set above stock → `409 INSUFFICIENT_STOCK` with `details.available`.
- [ ] **33** adding an existing product increments (no duplicate line).
- [ ] **34** quantity 0/negative → `400`; removal via `DELETE`.
- [ ] **35** `subtotal = Σ(unitPrice × quantity)` of available lines, server-computed.
- [ ] **36** a product price change updates subtotal on next `GET /cart`.
- [ ] **37** cart identical after logout/login and on a second device.
- [ ] **38** deleted/under-stock line flagged `unavailable` in `GET /cart`.
- [ ] **39** a customer cannot read/modify another customer's cart (no user-id param).

---

## 8. Test plan

- **Supertest:** stock caps + `details.available` (31,32), increment (33), quantity validation (34),
  server subtotal + price-change reflection (35,36), unavailable flag (38), isolation (39).
- **RTL:** stepper + remove/clear; `INSUFFICIENT_STOCK` message display; unavailable badge; empty
  state disables checkout.
- Persistence (37) verified via Supertest round-trip (second fetch with same token).
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
