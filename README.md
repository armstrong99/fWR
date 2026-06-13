# Fintech Webhook Relay

A webhook relay service built with AdonisJS v6, BullMQ, PostgreSQL, and Vue 3. Clients register endpoints, fire events, and the system delivers payloads with automatic retries, HMAC signing, and a real-time audit dashboard.

---

## Running the App

### Option A — Docker (recommended, zero setup)

```bash
docker compose up --build
```

This builds all images, starts Postgres and Redis, runs database migrations automatically inside the API container, starts the API server and background worker, and serves the Vue frontend — no manual steps required.

| Service  | URL                       |
|----------|---------------------------|
| Frontend | http://localhost:5173      |
| API      | http://localhost:3333/api  |

To run detached:

```bash
docker compose up --build -d
docker compose logs -f    # tail logs
docker compose down       # stop and remove containers
```

---

### Option B — Local development

**Prerequisites:** Node 20, PostgreSQL 16, Redis 7

**1. Install dependencies**

```bash
npm install
cd frontend && npm install && cd ..
```

**2. Configure environment**

Copy `.env.docker` to `.env` and update connection details to point at your local instances:

```bash
cp .env.docker .env
# Edit .env: set DB_HOST=127.0.0.1, REDIS_HOST=127.0.0.1, etc.
```

**3. Run migrations**

```bash
npm run migration:run
```

**4. Start the API server** (with hot reload)

```bash
npm run dev
```

**5. Start the background worker** (separate terminal)

```bash
node --loader ts-node/esm bin/worker.ts
```

**6. Start the frontend dev server** (separate terminal)

```bash
cd frontend && npm run dev
```

---

## Authentication

All API requests require:

```
Authorization: Bearer dev-secret-key-change-in-production
```

This value comes from `API_SECRET_KEY` in your `.env` / `.env.docker`.

---

## Running the Tests

### Backend unit tests

Tests live in `tests/unit/`. They run in a Node environment with no database required.

```bash
npm test
```

| File | What it covers |
|------|----------------|
| `tests/unit/auth_middleware.test.ts` | Bearer token validation — missing header, wrong token, correct token passes through |
| `tests/unit/hmac.test.ts` | HMAC-SHA256 signature computation and `X-Ezrah-Signature` header format |
| `tests/unit/retry_logic.test.ts` | Backoff schedule constants, 4xx abandon logic, 5xx retry logic, 429 Retry-After handling |

---

### Frontend unit tests

Tests live in `frontend/src/tests/`. They run in a jsdom environment using Vitest and `@vue/test-utils`.

```bash
cd frontend && npm test
```

| File | What it covers |
|------|----------------|
| `frontend/src/tests/ErrorBanner.test.ts` | `ErrorBanner` component — hidden when null, shows message, reacts to prop changes |
| `frontend/src/tests/StatusBadge.test.ts` | `StatusBadge` component — correct label and CSS class for all 5 delivery statuses and endpoint active/inactive |
| `frontend/src/tests/usePolling.test.ts` | `usePolling` composable — immediate fetch on mount, interval fires, `lastRefreshed` updates, `stop()` cancels, unmount cleanup |
| `frontend/src/tests/apiClient.test.ts` | Axios instance — `Authorization` header injected automatically, correct `baseURL` |

---

### Integration test — delivery retry flow

`tests/integration/delivery_retry.test.ts` tests the full delivery pipeline against a **real PostgreSQL database and a real local HTTP server**. Nothing is mocked.

**What it tests:**

**Suite 1 — 5xx retry exhaustion**
Registers an endpoint pointing at a local mock server that always returns `500`, fires an event via the API, then calls `processDelivery()` five times directly (bypassing the queue to avoid real wait times). Asserts:
- Attempts 1–4 leave the delivery in `failed` status with `next_attempt_at` scheduled
- Attempt 5 flips status to `abandoned` with `next_attempt_at = null`
- The `delivery_attempts` table has exactly 5 rows, one per attempt
- The backoff schedule constants are `[10s, 30s, 2min, 10min, 30min]`

**Suite 2 — 4xx immediate abandon**
Same setup but the mock server returns `404`. A single call should immediately set status to `abandoned` — no retry scheduled.

**Requirements before running:**
- PostgreSQL running locally (`127.0.0.1:5432`, user `postgres`, password `postgres`, db `webhook_relay`)
- API server running on `http://localhost:3333`
- Migrations already applied

```bash
# Start only Postgres and Redis via Docker
docker compose up -d postgres redis

# Run migrations
npm run migration:run

# Start the API server in a separate terminal
npm run dev

# Run the integration test
npx vitest run tests/integration/delivery_retry.test.ts
```

---

## Project structure

```
.
├── app/
│   ├── controllers/        # Route handlers
│   ├── middleware/          # Auth + exception handler
│   ├── models/              # Lucid ORM models
│   ├── services/            # Business logic (delivery worker, queue, HMAC)
│   └── validators/          # VineJS request validators
├── bin/
│   ├── server.ts            # HTTP server entrypoint
│   └── worker.ts            # BullMQ worker entrypoint
├── config/                  # AdonisJS config (app, database, logger, bodyparser)
├── database/migrations/     # Lucid migrations (endpoints, deliveries, attempts)
├── start/                   # Kernel bootstrap and routes
├── tests/
│   ├── unit/                # Backend unit tests (no DB)
│   └── integration/         # Full end-to-end delivery retry test
├── frontend/                # Vue 3 + Vite dashboard
│   └── src/tests/           # Frontend component and composable tests
├── DECISIONS.md             # Production architecture recommendations
├── docker-compose.yml
└── Dockerfile
```

---

## Architecture overview

| Layer | Technology |
|-------|------------|
| API server | AdonisJS v6, TypeScript strict mode |
| Background jobs | BullMQ v5 backed by Redis |
| Database | PostgreSQL 16 via Lucid ORM |
| Frontend | Vue 3 + Vite + Pinia + Vue Router |
| Signing | HMAC-SHA256 (`X-Ezrah-Signature: sha256=<hex>`) |
| Auth | Bearer token middleware (`API_SECRET_KEY` env var) |
| Retry schedule | 10s → 30s → 2min → 10min → 30min (5 attempts max) |

See `DECISIONS.md` for production recommendations on secret storage, queue topology, crash recovery, and at-least-once vs. exactly-once delivery semantics.
