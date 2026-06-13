# Architecture Decisions

---

## Secret Storage

### What we do now
Webhook signing secrets are stored in plaintext in the `secret_encrypted` column (named defensively for future migration). The column is marked `serializeAs: null` in the Lucid model so the raw value is never returned in any API response.

### Why plaintext here
HMAC signing requires the raw secret on every delivery. A one-way hash (bcrypt, argon2) is irreversible — you cannot recompute a signature from a hash. Column-level encryption adds key-rotation complexity that isn't warranted at this stage.

### What to do in Production
1. **Encrypt at the column level.** Use AES-256-GCM (or AdonisJS's built-in `Encryption` service) to encrypt the secret before writing and decrypt before each delivery. This means a leaked database dump exposes ciphertext, not usable secrets.
2. **Store the encryption key outside the database.** Put it in an environment variable backed by a secrets manager (AWS Secrets Manager, HashiCorp Vault, GCP Secret Manager). Never commit it to source control.
3. **Rotate the encryption key periodically.** Re-encrypt all rows during a maintenance window; the column name `secret_encrypted` is already a signal for this migration.
4. **Enable database encryption at rest.** RDS, Cloud SQL, and Aurora all support this with one checkbox. It protects against physical disk theft but not a compromised application.
5. **Audit access.** Log every read of the secret column. Legitimate reads only happen inside the delivery worker — any other access is anomalous.

---

## Queue Topology

### What we do now
A **single shared queue** (`webhook-delivery`) with per-endpoint BullMQ rate limiting (max 20 req/min per endpoint via `groupKey`). One queue keeps operations simple — one Redis stream to monitor, one set of workers to scale.

### Why not per-client or per-endpoint queues
Separate queues per endpoint would mean hundreds or thousands of Redis streams, each with their own consumer group. Memory pressure grows linearly. Monitoring becomes impractical. The isolation benefit is achievable with rate limiting at a fraction of the cost.

### How starvation is prevented
Each endpoint gets its own rate-limit bucket (`groupKey: endpoint.id`). A 429-throttled or slow endpoint only blocks jobs in its own bucket — the worker continues processing all other endpoints freely. A completely dead endpoint will exhaust its 5 attempts and be abandoned; it never holds a lock on the queue itself.

### What to do in Production
1. **Run multiple worker processes (horizontal scaling).** The BullMQ worker uses `concurrency: 10` per process. Add more worker containers behind the same Redis queue as traffic grows — no queue restructuring needed.
2. **Separate high-volume clients into a priority queue.** If one client generates 90% of events, give them a dedicated queue with a dedicated worker pool. This prevents their volume from degrading p99 latency for other clients.
3. **Set a dead-letter queue (DLQ).** Configure BullMQ to move permanently-failed jobs to a separate `webhook-delivery-dlq` queue instead of just marking them abandoned in the DB. This lets you replay them later without re-ingesting the original event.
4. **Monitor queue depth.** Alert if `waiting + delayed` jobs exceed a threshold (e.g., 1000). That's the early warning that workers are falling behind. The `GET /api/metrics` endpoint exposes this.
5. **Tune concurrency per worker.** `concurrency: 10` is conservative. Profile your outbound HTTP latency — if average delivery takes 200 ms, a single process can theoretically handle ~50 deliveries/sec. Raise concurrency accordingly, but watch Redis connection count.

---

## Crash Recovery

### What we do now
BullMQ stores job state in Redis. When a worker picks up a job it moves to `active` with a lock (default TTL: 30 s). If the worker process is killed mid-delivery (`kill -9`), the lock expires and BullMQ's stall checker re-queues the job automatically — typically within 30–60 seconds. The `delivery_attempts` table records each attempt, so the attempt count is accurate even across crashes.

### What to do in Production
1. **Keep the stall interval short.** Default is 30 s lock + 15 s check interval. For a financial relay, consider dropping the lock TTL to 15 s and the check interval to 5 s so stalled jobs are recovered faster.
2. **Run Redis with persistence enabled.** Use `AOF` (append-only file) with `appendfsync everysec` or `RDB` snapshots. If Redis itself crashes, job state survives. Without this, all in-flight and queued jobs are lost on a Redis restart.
3. **Use Redis Sentinel or Redis Cluster.** A single Redis node is a single point of failure. Sentinel provides automatic failover; Cluster provides both failover and horizontal sharding.
4. **Deploy workers with graceful shutdown.** The worker calls `worker.close()` on `SIGTERM`, which waits for in-flight jobs to finish before exiting. Kubernetes and ECS both send SIGTERM before SIGKILL — make sure your `terminationGracePeriodSeconds` is long enough (at least 15 s) to let the current delivery complete.
5. **Never use `SIGKILL` (kill -9) in orchestration.** In production tooling (deploy scripts, autoscalers), always send SIGTERM and wait. Reserve SIGKILL for true emergencies only.

---

## At-Least-Once vs Exactly-Once

### What we do now
This system implements **at-least-once** delivery. A crash mid-delivery causes the job to be retried, which may deliver the same payload twice to the subscriber.

We mitigate duplicates in two ways:
1. **Stable `jobId`** — the BullMQ job ID equals `delivery.id`, so re-enqueuing the same delivery (e.g., via the retry API) does not create a duplicate job if one already exists in the queue.
2. **`X-Ezrah-Delivery-Id` header** — sent on every HTTP request so subscribers can deduplicate on their side using this as an idempotency key.

### Why not exactly-once
True exactly-once across an HTTP call and a database write requires a distributed transaction — you would need to atomically commit "job done" and "HTTP delivered" in the same operation. HTTP is not transactional. The only real path to exactly-once is two-phase commit, which is fragile, slow, and operationally complex for marginal gain.

### Why at-least-once is the right trade-off for a financial relay
Missing a delivery entirely (at-most-once) is worse than a duplicate in a financial context. A duplicate `payment.completed` event that a subscriber ignores via idempotency is recoverable. A missed `payment.completed` that triggers no action may cause real financial harm.

### What to do in Production
1. **Document the idempotency contract.** Make `X-Ezrah-Delivery-Id` a first-class guarantee in your API docs. Subscribers must deduplicate on this key — this is the standard pattern used by Stripe, GitHub, and every major webhook provider.
2. **Store a delivery receipt before sending.** Write a `delivery_receipts` table row (keyed on `delivery_id`) inside a DB transaction before making the HTTP call. If the worker crashes after the HTTP call succeeds but before the DB update, the stall-recovery retry will see the receipt row and skip the HTTP call. This upgrades you from at-least-once to effectively-once for the common crash case.
3. **Expose deduplication window clearly.** Tell subscribers how long you retain `delivery_ids` so they know how far back their idempotency store needs to reach (e.g., 7 days).
4. **Alert on retried deliveries.** A delivery with `attempts > 1` and `status = delivered` means a subscriber received it more than once. Track this metric — a spike indicates a systemic reliability problem worth investigating.
