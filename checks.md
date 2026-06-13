# checks.md

---

## How to use this file

Run every check in order. A task is **not done** until every single one passes. No partial credit.

---

## 1. Docker & Boot

```bash
docker compose up --build
```

- [ ] All 4 services start without error: `postgres`, `redis`, `api`, `worker`
- [ ] No "port already in use", no missing env var crashes
- [ ] API is reachable at `http://localhost:3333`

---

## 2. Database

```bash
docker compose exec api node ace migration:run
```

- [ ] Migrations run clean — zero errors
- [ ] `webhook_endpoints` table exists with every column in the spec
- [ ] `webhook_deliveries` table exists with every column in the spec
- [ ] `status` column is a proper Postgres enum, not a plain varchar
- [ ] `endpoint_id` FK constraint actually exists (check with `\d webhook_deliveries`)

---

## 3. Auth Middleware

```bash
# Must 401
curl -s -o /dev/null -w "%{http_code}" -X GET http://localhost:3333/api/endpoints
# Must 401
curl -s -o /dev/null -w "%{http_code}" -X GET http://localhost:3333/api/endpoints \
  -H "Authorization: Bearer wrongkey"
# Must 200
curl -s -o /dev/null -w "%{http_code}" -X GET http://localhost:3333/api/endpoints \
  -H "Authorization: Bearer $API_SECRET_KEY" \
  -H "X-Client-Id: client_abc"
```

- [ ] No token → `401`
- [ ] Wrong token → `401`
- [ ] Correct token → not `401`

---

## 4. Endpoint Management

```bash
# Register
curl -s -X POST http://localhost:3333/api/endpoints \
  -H "Authorization: Bearer $API_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "client_id": "client_abc",
    "url": "https://webhook.site/your-test-id",
    "secret": "supersecret",
    "event_types": ["payment.completed", "kyc.approved"]
  }'
```

- [ ] Returns `201` with the created endpoint object
- [ ] `id` is a valid UUID
- [ ] `secret` is **not** returned in plaintext in the response (if encrypted/hashed — it should not echo back the raw value)
- [ ] `is_active` is `true`

```bash
# List
curl -s -X GET "http://localhost:3333/api/endpoints?client_id=client_abc" \
  -H "Authorization: Bearer $API_SECRET_KEY"
```

- [ ] Returns only endpoints for `client_abc`, not all rows in the table

```bash
# Deactivate — use the id from the register response
curl -s -X DELETE http://localhost:3333/api/endpoints/<id> \
  -H "Authorization: Bearer $API_SECRET_KEY"
```

- [ ] Returns `200` or `204`
- [ ] Row still exists in DB — `is_active` is now `false`, not deleted
- [ ] Re-listing for `client_abc` does not include the deactivated endpoint (or clearly marks it inactive)

---

## 5. Event Ingestion & Fan-out

First re-register a fresh active endpoint. Then:

```bash
curl -s -X POST http://localhost:3333/api/events \
  -H "Authorization: Bearer $API_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "client_id": "client_abc",
    "event_type": "payment.completed",
    "payload": { "amount": 5000, "currency": "USD" }
  }'
```

- [ ] Returns `202` — not `200`, not `201`
- [ ] Response is immediate, does not wait for delivery to complete
- [ ] One `WebhookDelivery` row created per matching endpoint, `status = pending`
- [ ] No delivery created for inactive endpoints
- [ ] No delivery created for endpoints with non-matching `event_types`
- [ ] No delivery created for endpoints of a different `client_id`

---

## 6. BullMQ Worker & Delivery

Use a real listener (webhook.site or a local `nc -l` server) for the endpoint URL.

- [ ] Worker picks up the job and POSTs to the endpoint within a few seconds
- [ ] Request body matches the delivery envelope exactly:
  ```json
  {
    "id": "<delivery_uuid>",
    "event_type": "payment.completed",
    "created_at": "<ISO timestamp>",
    "payload": { "amount": 5000, "currency": "USD" }
  }
  ```
- [ ] Request includes `Content-Type: application/json`
- [ ] Request includes `X-Ezrah-Signature: sha256=<hex>`
- [ ] Request includes `X-Ezrah-Delivery-Id`
- [ ] `WebhookDelivery.status` is `delivered` after success
- [ ] `delivered_at` is set
- [ ] `attempts` is `1`

---

## 7. HMAC Signature

Grab the raw body and the `X-Ezrah-Signature` header from a received delivery, then verify manually:

```bash
echo -n '{"id":"...","event_type":"payment.completed","created_at":"...","payload":{"amount":5000,"currency":"USD"}}' \
  | openssl dgst -sha256 -hmac "supersecret"
```

- [ ] Output matches the hex value in `X-Ezrah-Signature` exactly

---

## 8. Retry Logic

Point an endpoint at a URL that returns `500`. Trigger an event.

- [ ] Worker retries up to 5 times, not more
- [ ] Delays between attempts follow the spec: ~10s, ~30s, ~2min, ~10min, ~30min (give or take BullMQ scheduling drift)
- [ ] `attempts` increments on every try
- [ ] `last_http_status` is `500`
- [ ] After 5 failures, `status = abandoned`
- [ ] `next_attempt_at` is null after abandonment

Now point an endpoint at a URL that returns `404`:

- [ ] No retry — immediately `abandoned` on first attempt

Now point an endpoint at a URL that returns `429` with `Retry-After: 30`:

- [ ] Next attempt is ~30s later, not the default backoff

Worker timeout:

- [ ] A URL that hangs indefinitely is killed after 10s and treated as a 5xx failure

---

## 9. Delivery Audit API

```bash
# List deliveries
curl -s "http://localhost:3333/api/deliveries?status=delivered" \
  -H "Authorization: Bearer $API_SECRET_KEY"

curl -s "http://localhost:3333/api/deliveries?endpoint_id=<id>" \
  -H "Authorization: Bearer $API_SECRET_KEY"
```

- [ ] Filters actually filter — passing `status=delivered` returns only delivered rows
- [ ] Both filters can be combined

```bash
# Single delivery
curl -s "http://localhost:3333/api/deliveries/<id>" \
  -H "Authorization: Bearer $API_SECRET_KEY"
```

- [ ] Returns full delivery metadata
- [ ] Includes attempt history — not just the latest attempt

```bash
# Manual retry
curl -s -X POST "http://localhost:3333/api/deliveries/<failed_id>/retry" \
  -H "Authorization: Bearer $API_SECRET_KEY"
```

- [ ] `status` resets to `pending` and job is re-enqueued
- [ ] A second delivery attempt actually fires
- [ ] Calling retry on a `delivered` delivery returns a `4xx`, not `200`

---

## 10. Rate Limiter

Enqueue 30+ deliveries to the same endpoint in quick succession.

- [ ] Worker does not send more than 20 requests/min to that endpoint
- [ ] Other endpoints are not blocked while this one is rate-limited

---

## 11. Worker Crash Recovery

Start a delivery to a slow endpoint, then `kill -9` the worker process mid-flight.

- [ ] Restart the worker
- [ ] The in-flight delivery is retried — it does not disappear silently
- [ ] `attempts` reflects the additional retry

---

## 12. Frontend — Boot

```bash
cd frontend && npm install && npm run dev
```

- [ ] Starts without errors
- [ ] Visiting `/` redirects to `/endpoints`
- [ ] All 3 routes render without a blank screen

---

## 13. Frontend — Endpoints View

- [ ] Form submits and the new endpoint appears in the table without a page reload
- [ ] Event types entered as comma-separated are sent as an array — verify in network tab
- [ ] Deactivate button fires the DELETE and the row updates immediately
- [ ] If the API returns an error, it is shown on screen — not just in the console

---

## 14. Frontend — Event Ingestion

- [ ] Submitting invalid JSON in the payload field surfaces a validation error before sending
- [ ] A successful `202` response is shown to the user
- [ ] A failed request (wrong client_id, bad event_type) shows the error inline

---

## 15. Frontend — Deliveries View

- [ ] Table polls every 5s — confirm with network tab
- [ ] A "last refreshed" timestamp updates each poll
- [ ] Polling stops when the component is unmounted — navigate away and confirm no more requests fire
- [ ] Status and endpoint_id filters work without a page reload
- [ ] Clicking a row navigates to `/deliveries/:id`

---

## 16. Frontend — Delivery Detail

- [ ] Full metadata is displayed
- [ ] Payload is rendered as formatted (indented) JSON, not a raw string dump
- [ ] Attempt history is visible — not just the last attempt
- [ ] Retry button fires `POST /api/deliveries/:id/retry`
- [ ] Retry button is disabled when status is `delivered`
- [ ] Error from retry call is shown on screen

---

## 17. DECISIONS.md

Open the file and verify each section exists and actually answers the question:

- [ ] **Secret storage** — states plaintext / hashed / encrypted, and gives a real reason, not a one-liner
- [ ] **Queue topology** — explains the chosen approach and explicitly addresses endpoint starvation
- [ ] **Crash recovery** — explains what happens to an in-flight job if the worker dies
- [ ] **At-least-once vs exactly-once** — acknowledges the trade-off, doesn't just say "I chose at-least-once"

---

## 18. Code Quality (manual review)

- [ ] TypeScript strict mode is on (`"strict": true` in tsconfig) — `tsc --noEmit` passes clean
- [ ] No `any` types used as an escape hatch
- [ ] No commented-out dead code committed
- [ ] Vue components each have a single clear responsibility — no 300-line god components
- [ ] No API errors silently swallowed in `catch` blocks

---

## Definition of Done

**All 18 sections pass. Not 17. Not "mostly". All of them.**

If the worker retries correctly but the frontend polling leaks — not done. If DECISIONS.md exists but doesn't actually address starvation — not done. If the HMAC is attached but the hex doesn't verify — not done.
