# DineHub — Architectural Decisions

## Overview

DineHub is a two-sided restaurant ordering platform. Restaurant owners publish menus; customers browse restaurants, build a cart, and place orders for **delivery** or **dine-in**. The system is deliberately simple: one process per tier, one database file, zero external services.

```
┌─────────────┐     HTTP/JSON      ┌──────────────┐     sync calls    ┌──────────┐
│  React SPA  │ ─────────────────▶ │  Express API │ ────────────────▶ │  SQLite  │
│  (Vite)     │ ◀───────────────── │  (Node/TS)   │ ◀──────────────── │  (WAL)   │
└─────────────┘                    └──────────────┘                   └──────────┘
```

---

## 1. Monorepo Layout

```
.
├── backend/          Express API + SQLite
├── frontend/         React SPA (Vite)
├── docs/             This file
├── docker-compose.yml
└── package.json      Root orchestration scripts
```

**Why a monorepo?** Two packages share a conceptual domain model (User, Order, MenuItem). Co-locating them keeps types visually aligned and makes atomic cross-cutting changes (e.g. adding an order field) trivial to review. We avoided workspace tooling (Turborepo, Nx) because `npm --prefix` scripts are sufficient for two packages.

---

## 2. Backend

### 2.1 Framework: Express

Express was chosen over Fastify/Koa for maximal ecosystem compatibility (helmet, cors, supertest all work without adapters). At this traffic scale the performance gap is irrelevant.

### 2.2 Database: SQLite via `better-sqlite3`

| Decision | Rationale |
|---|---|
| **SQLite** | Zero-ops persistence. Entire state lives in a single file backed by a Docker volume. WAL mode gives concurrent readers. |
| **`better-sqlite3`** (synchronous) | Route handlers are dominated by single-row lookups. The event-loop overhead of an async driver exceeds the query time. Synchronous calls also make transactions trivial (`db.transaction(() => {...})`) with no connection-pooling complexity. |
| **Prices stored as integer cents** | Avoids IEEE-754 rounding errors. `1299` = $12.99. The frontend handles display formatting. |
| **Idempotent schema-on-boot** | `CREATE TABLE IF NOT EXISTS` runs every startup. No migration framework — schema changes are additive and rare at this scale. |

**Schema integrity lives in the database, not just the app layer.** The `orders` table enforces fulfillment validity with a `CHECK` constraint:

```sql
CHECK (
  (fulfillment_type = 'delivery' AND delivery_address IS NOT NULL)
  OR
  (fulfillment_type = 'dine_in' AND (table_number IS NOT NULL OR check_in_code IS NOT NULL))
)
```

Even a buggy route handler cannot persist an order with nowhere to send it.

### 2.3 Authentication

- **bcrypt** with 12 rounds (4 in tests for speed). Raw passwords never touch the database.
- **JWT** (HS256, 7-day expiry) returned on login/register. Stateless — no session store.
- **Role embedded in token** (`customer` | `restaurant`). Authorisation is two middleware layers: `requireAuth` → `requireRole`.
- **Production safety net:** the app **refuses to boot** if `NODE_ENV=production` and `JWT_SECRET` is the development default.

Tokens are sent via `Authorization: Bearer`. We deliberately avoided httpOnly cookies to keep the API callable from native mobile clients without a cookie jar. CSRF is a non-issue because we never read credentials from cookies.

### 2.4 Authorisation Model

Every mutating endpoint scopes queries by the authenticated principal:

```sql
-- Menu update: ownership enforced in the WHERE clause, not a separate check
UPDATE menu_items SET ... WHERE id = ? AND restaurant_id = (SELECT id FROM restaurants WHERE owner_id = ?)
```

This eliminates the TOCTOU gap between "check ownership" and "perform write."

### 2.5 Order Integrity

The order creation flow **never trusts client prices**. The flow:

1. Client sends `{ menu_item_id, quantity }[]`.
2. Server fetches those items, filters by `restaurant_id = ?` **and** `is_available = 1`.
3. Any unmatched ID → 400 immediately.
4. Total is computed server-side from DB prices.
5. Order + line items inserted in a **single SQLite transaction**.

Line items snapshot the price and name at order time (`unit_price_cents`, `item_name`), so later menu edits don't rewrite history.

### 2.6 Validation

Every request body passes through a **Zod schema** before touching business logic. Zod errors flow to a centralised error middleware that maps them to `400` with field-level details. The same middleware catches SQLite constraint violations and maps them to appropriate HTTP codes (409 for UNIQUE, 400 for CHECK/FK).

---

## 3. The Dine-In Check-In Code (the "creative" bit)

When a customer orders on-site but doesn't know their table number (bar seating, outdoor area, waiting for a table), they select **"Check-in code"**. The server generates a 4-character code from a confusion-resistant alphabet (no `0/O`, `1/I`):

```
Generated: X7K2
```

The customer shows this code to staff. Staff look it up in the orders dashboard. This decouples ordering from seating — customers can order while waiting and the kitchen starts prep immediately.

The code is generated with `crypto.randomBytes`, not `Math.random`, so it's unpredictable. With 31⁴ ≈ 900K combinations and a few dozen active dine-in orders at any time, collisions are practically negligible (and harmless — codes are per-order, not authentication).

### 3.1 Presence Verification

A customer could select *"I'm here"* while sitting on their couch, wasting food and staff time. We prevent this with a **restaurant-level dine-in code**:

```
┌─────────────────────────┐
│   Today's dine-in code  │
│                         │
│      K7M2-9FXP          │
│                         │
└─────────────────────────┘
```

- Restaurants generate/rotate this code from their dashboard (`POST /api/restaurants/dine-in-code`).
- It's printed on table tents or displayed on a screen at the entrance.
- Every dine-in order **must include a matching `presence_code`** or the backend returns `403`.
- Comparison uses `crypto.timingSafeEqual` and normalises case/whitespace/hyphens, so `k7m29fxp` matches `K7M2-9FXP`.
- The code is **stripped from all public restaurant responses** (`GET /api/restaurants`, `GET /api/restaurants/:id`). Only owner endpoints (`GET /api/menu`) return it. A `PublicRestaurant` TypeScript type enforces this distinction statically.
- If the restaurant has never generated a code (`dine_in_code IS NULL`), dine-in orders are rejected with `409` — the restaurant hasn't opted in yet.

**Threat model:** this stops remote abuse, not a determined attacker. Someone who photographs the code on their way out can share it. That's an acceptable trade-off — the restaurant can rotate the code daily (or immediately, if they suspect leakage), and the friction stops casual/accidental misuse, which is the actual problem.

**Why not GPS?** Indoor GPS is unreliable, the permission prompt adds friction, and `navigator.geolocation` is trivially spoofable from devtools. The code is simpler *and* harder to bypass.

---

## 4. Frontend

### 4.1 Stack

| Choice | Why |
|---|---|
| **Vite** | Sub-second HMR, native ESM, TypeScript out of the box. |
| **React Router v6** | Declarative nested routes; `<Navigate>` for role-based redirects. |
| **Plain CSS** | ~300 lines covers the whole app. A CSS framework would ship more bytes than the styles it replaces. |
| **No state library** | `AuthContext` holds the session; everything else is local component state or server state refetched on navigation. |

### 4.2 Routing & Access Control

```
/                  → redirects: customer → RestaurantList, restaurant → Dashboard
/login, /register  → public
/restaurants/:id   → customer only (browse + cart + checkout)
/orders            → customer only (order history, cancel, edit notes)
/dashboard         → restaurant only (menu CRUD)
/dashboard/orders  → restaurant only (incoming orders, advance status)
```

`<ProtectedRoute role="...">` wraps each private route. It reads the hydrated auth context (which itself calls `/api/auth/me` on mount) so direct URL access and page refreshes are handled correctly.

### 4.3 API Client

A single `fetch` wrapper in `api/client.ts` that:
- Reads the JWT from `localStorage` and attaches the `Authorization` header.
- Unwraps `{ error }` responses into thrown `Error` objects so components can `try/catch`.
- Exports a typed `api` object — one method per endpoint, fully typed inputs and outputs.

**No axios, no react-query.** Both are excellent but add surface area we don't use. Page components call `api.*` directly and hold results in `useState`.

---

## 5. Testing

### Backend (`vitest` + `supertest`)

- **In-memory SQLite** (`:memory:`) — zero filesystem I/O, `resetDb()` between tests.
- `fileParallelism: false` because all tests share one DB connection singleton.
- `bcryptRounds: 4` in test mode so auth tests don't spend 200ms per hash.
- **38 integration tests** covering auth, menu CRUD ownership, order creation edge cases (wrong-restaurant items, unavailable items, fulfillment validation), and the full permission matrix (customer can only cancel, restaurant can advance status, neither can touch the other's resources).

### Frontend (`vitest` + `@testing-library/react`)

- `jsdom` environment.
- Tests focus on the two highest-value interactive components: `CheckoutForm` (delivery/dine-in/check-in mode switching) and `MenuItemForm` (cents↔dollars conversion).
- `LoginPage` tests the auth flow integration with a mocked API client.

---

## 6. Docker & Deployment

### Multi-stage builds

Both Dockerfiles use a `builder` stage (compile TS / bundle JS) and a slim `runtime` stage. The backend image ships only `dist/` + production deps. The frontend image is just `nginx:alpine` serving static files.

### nginx as the edge

The frontend container's nginx does triple duty:
1. Serves the SPA with `try_files ... /index.html` fallback (so `/restaurants/5` works on refresh).
2. Sets `Cache-Control: immutable` on `/assets/*` (Vite's content-hashed bundles).
3. **Reverse-proxies `/api/*` to the backend container** — so the browser only talks to one origin. No CORS in production.

### Persistence

SQLite lives on a named volume (`dinehub-data`). `docker compose down` preserves data; add `-v` to wipe.

### Secrets

`docker-compose.yml` uses `${JWT_SECRET:?required}` — Compose refuses to start without it. No accidental deploys with the dev secret.

---

## 7. What Would Change at Scale

This architecture is correct for thousands of orders/day. Beyond that:

| Limit | Fix |
|---|---|
| SQLite single-writer | Move to Postgres. The `better-sqlite3` calls map almost 1:1 to `pg` parameterised queries. |
| Polling for order status | Server-Sent Events on `/api/orders/stream`. |
| JWT revocation | Shorten access token to 15min, add a refresh-token rotation endpoint. |
| Multi-restaurant owners | Drop the `UNIQUE` on `restaurants.owner_id`, add `restaurant_id` to the menu management routes. |
