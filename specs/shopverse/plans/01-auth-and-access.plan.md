# 01 — Auth & Access Control

**Summary:** Registration, login, logout, current-user, and security-question password recovery,
plus the JWT + role machinery that every other feature's access control depends on.

**Role(s):** public (register/login/recovery), any authenticated (logout/me), foundation for
`customer` / `merchant` / `admin` gating.

**Spec refs:** US-1 (§6), §4.2, §5.3 Auth; ACs **1–12**, **89**, **95**; decisions Q3, Q7, G3.

**Prerequisites:** Phase 0 foundation (see [README](./README.md)). Nothing else.

---

## 1. Scope

**In:** register (customer/merchant), login with role-based redirect, logout (client token
disposal), `GET /auth/me`, forgot-password via security question, bearer-JWT issue/verify, role
authorization middleware, auth rate limiting, banned-account refusal at login.

**Out:** email/reset-link flow, refresh-token rotation, admin **self**-registration (admin is seeded
— see [Admin plan](./10-admin-panel.plan.md)); profile edit & change-password live in the
[Profile plan](./08-customer-profile.plan.md).

---

## 2. Data model (`models/User.js`)

| Field | Rules |
|---|---|
| `name` | 2–80 chars, trimmed |
| `email` | RFC-5322-ish, ≤254, **lowercased**, **unique** |
| `passwordHash` | bcrypt hash; never returned/logged |
| `role` | enum `customer\|merchant\|admin`, **immutable**; self-register limited to customer/merchant |
| `status` | enum `active\|banned`, default `active` |
| `banReason` | string ≤500, optional |
| `securityQuestion` | one of `config/securityQuestions.js` list |
| `securityAnswerHash` | bcrypt hash of the answer; never returned/logged |
| `avatarUrl` | optional, default `''` (used by Profile plan) |
| `addresses[]` | embedded (used by Checkout plan) |
| timestamps | `createdAt`, `updatedAt` |

- JSON transform strips `passwordHash`, `securityAnswerHash`, `__v`.
- Index: `email` unique.
- `toUserResponse(user)` helper returns `{id, name, email, role, status, banReason}` only.

---

## 3. API contract (`/api/v1/auth`)

| Method | Path | Auth | Request | Success |
|---|---|---|---|---|
| POST | `/auth/register` | public | `{name, email, password, role, securityQuestion, securityAnswer}` | 201 `{user, accessToken}` |
| POST | `/auth/login` | public | `{email, password}` | 200 `{user, accessToken, redirectTo}` |
| POST | `/auth/logout` | any | – | 204 |
| GET | `/auth/me` | any | – | 200 `{user}` |
| POST | `/auth/forgot-password` | public | `{email, securityQuestion, securityAnswer, newPassword}` | 200 (generic) |

- `redirectTo`: `/merchant/dashboard` (merchant), `/admin` (admin), `/` (customer).
- Login failure (unknown email **or** wrong password) → `401 INVALID_CREDENTIALS`, **identical body**
  (no user enumeration).
- Forgot-password returns a **generic** 200 regardless of whether the email/answer matched.

---

## 4. Validation & business rules (§4.2)

- `password`: 8–72 chars, ≥1 letter and ≥1 digit. `role=admin` on register → `400`.
- `securityQuestion` must be from the fixed list; `securityAnswer` is hashed like a password.
- Duplicate email → `409 EMAIL_TAKEN`.
- Banned account at login → `403 FORBIDDEN` surfacing `banReason`.
- Rate limit `/auth/*`: **20 requests / 15 min per IP+email** → `429 RATE_LIMITED`.
- Passwords/answers hashed with bcrypt (cost from env). Tokens time-limited; expired/malformed/
  tampered → `401`.

**Error codes:** `EMAIL_TAKEN` (409), `INVALID_CREDENTIALS` (401), `VALIDATION_ERROR` (400),
`FORBIDDEN` (403), `RATE_LIMITED` (429).

---

## 5. Backend build steps

1. **`config/securityQuestions.js`** — export the fixed question list + an `isValidQuestion()`
   check.
2. **`utilities/hash.js`** — `hashPassword`, `comparePassword` (bcrypt). Reuse for answers.
3. **`utilities/jwt.js`** — `signToken({id, role})`, `verifyToken(token)` with expiry from env.
4. **`models/User.js`** — schema per §2, unique email index, JSON transform, `toUserResponse`.
5. **`services/authService.js`**
   - `register(payload)`: normalise email, reject `role=admin`, check duplicate, hash password +
     answer, create user, sign token, return `{user, accessToken}`.
   - `login({email, password})`: look up by email; on miss **or** bad password throw the **same**
     `INVALID_CREDENTIALS`; reject `banned` with `403` + reason; sign token; compute `redirectTo`.
   - `getMe(userId)`: return `toUserResponse`.
   - `forgotPassword({email, securityQuestion, securityAnswer, newPassword})`: verify email+question+
     answer; on success set new hash; **always** return the same generic result.
6. **`middleware/authenticate.js`** — read bearer token, verify, attach `req.user`; `401` on
   failure. **`optionalAuthenticate.js`** — attach if present, never reject.
7. **`middleware/authorize.js`** — `authorize(...roles)` → `403` on mismatch.
8. **`middleware/rateLimiter.js`** — `authLimiter` (20/15min per IP+email).
9. **`controllers/authController.js`** — thin handlers wrapping the service (via `asyncHandler`).
10. **`routes/authRoutes.js`** — wire endpoints; apply `authLimiter` to register/login/forgot;
    mount `/api/v1/auth` in `app.js`.

---

## 6. Frontend build steps

1. **`services/authApi.js`** — `register`, `login`, `logout`, `getMe`, `forgotPassword` over
   `apiClient`.
2. **`context/AuthContext.jsx` + `hooks/useAuth.js`** — store token (localStorage), bootstrap via
   `getMe` on load, expose `user`, `login`, `logout`, `register`, loading state. On `logout` clear
   token + user.
3. **`components/routing/ProtectedRoute.jsx`** — redirect unauthenticated → `/login`; if
   `allowedRoles` set and role mismatches → access-denied (`/not-permitted`).
   **`PublicRoute.jsx`** — bounce authenticated users away from auth pages via `redirectTo`.
4. **Pages:** `LoginPage` (role redirect; show ban message on 403), `RegisterPage` (role choice +
   security-question select), `AccountRecoveryPage` (forgot-password), `NotPermittedPage`,
   `NotFoundPage`.
5. **Wire `App.jsx`** routes: public auth routes under `PublicRoute`; role areas under
   `ProtectedRoute allowedRoles={[…]}`.

---

## 7. Acceptance criteria

- [ ] **1** valid customer register → 201, no `passwordHash` in body.
- [ ] **2** valid merchant register (with question+answer) → merchant user, no store record.
- [ ] **3** existing email → `409 EMAIL_TAKEN`.
- [ ] **4** password <8 or no digit → `400` with field details.
- [ ] **5** `role=admin` on register → `400`.
- [ ] **6** wrong password → `401 INVALID_CREDENTIALS`.
- [ ] **7** unknown email → `401 INVALID_CREDENTIALS`, body identical to #6.
- [ ] **8** customer login `redirectTo:"/"`; merchant `"/merchant/dashboard"`.
- [ ] **9** time-limited JWT; expired/malformed/tampered → `401`.
- [ ] **10** logout → `204`; subsequent `/auth/me` → `401`.
- [ ] **11** >20 failed logins / 15 min / IP → `429`.
- [ ] **12** customer visiting `/merchant/dashboard` → API `403`, UI access-denied.
- [ ] **89** role mismatch → `403`; missing token → `401`.
- [ ] **95** correct security answer resets password; wrong answer/unknown email → generic response,
      no enumeration.

---

## 8. Test plan

- **Supertest:** register validation (3,4,5), login parity (6,7), redirect (8), token rejection (9),
  logout (10), rate limit (11), role guard (12,89), recovery non-enumeration (95).
- **RTL:** unauthenticated redirect to `/login`; customer on merchant route → access-denied;
  role-based redirect after login; ban message on 403.
- See [README → Definition of Done](./README.md#definition-of-done-every-feature-plan).
