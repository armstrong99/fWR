<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deliveriesApi } from '@/api/deliveries'
import type { WebhookDelivery } from '@/types'
import StatusBadge from '@/components/StatusBadge.vue'
import ErrorBanner from '@/components/ErrorBanner.vue'

const route = useRoute()
const router = useRouter()

const delivery = ref<WebhookDelivery | null>(null)
const error = ref<string | null>(null)
const retryError = ref<string | null>(null)
const retrySuccess = ref<string | null>(null)
const loading = ref(true)
const retrying = ref(false)

const deliveryId = computed(() => route.params.id as string)

const prettyPayload = computed(() => {
  if (!delivery.value) return ''
  return JSON.stringify(delivery.value.payload, null, 2)
})

const isRetryDisabled = computed(
  () => delivery.value?.status === 'delivered' || retrying.value
)

onMounted(async () => {
  try {
    const res = await deliveriesApi.get(deliveryId.value)
    delivery.value = res.data
  } catch (err: unknown) {
    error.value = extractError(err)
  } finally {
    loading.value = false
  }
})

async function retry() {
  retryError.value = null
  retrySuccess.value = null
  retrying.value = true
  try {
    await deliveriesApi.retry(deliveryId.value)
    retrySuccess.value = 'Delivery re-enqueued successfully'
    if (delivery.value) delivery.value.status = 'pending'
  } catch (err: unknown) {
    retryError.value = extractError(err)
  } finally {
    retrying.value = false
  }
}

function extractError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    if (typeof e['error'] === 'string') return e['error']
  }
  return 'An error occurred'
}

function formatDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString()
}
</script>

<template>
  <div class="page">
    <div class="back-link">
      <button class="btn-ghost" @click="router.back()">← Back</button>
    </div>

    <div v-if="loading" class="text-muted">Loading...</div>
    <ErrorBanner :message="error" />

    <template v-if="delivery">
      <div class="detail-header">
        <div>
          <h1 class="page-title" style="margin-bottom: 4px">Delivery Detail</h1>
          <span class="mono text-muted">{{ delivery.id }}</span>
        </div>
        <StatusBadge :status="delivery.status" />
      </div>

      <div class="grid-2">
        <!-- Metadata -->
        <section class="card">
          <h2 class="section-title">Metadata</h2>
          <dl class="meta-list">
            <dt>Event Type</dt>
            <dd>{{ delivery.event_type }}</dd>

            <dt>Endpoint URL</dt>
            <dd class="mono">{{ delivery.endpoint?.url ?? delivery.endpoint_id }}</dd>

            <dt>Status</dt>
            <dd><StatusBadge :status="delivery.status" /></dd>

            <dt>Attempts</dt>
            <dd>{{ delivery.attempts }} / 5</dd>

            <dt>Last HTTP Status</dt>
            <dd>{{ delivery.last_http_status ?? '—' }}</dd>

            <dt>Last Error</dt>
            <dd class="text-muted">{{ delivery.last_error ?? '—' }}</dd>

            <dt>Next Attempt At</dt>
            <dd class="text-muted">{{ formatDate(delivery.next_attempt_at) }}</dd>

            <dt>Delivered At</dt>
            <dd class="text-muted">{{ formatDate(delivery.delivered_at) }}</dd>

            <dt>Created At</dt>
            <dd class="text-muted">{{ formatDate(delivery.created_at) }}</dd>

            <dt>Updated At</dt>
            <dd class="text-muted">{{ formatDate(delivery.updated_at) }}</dd>
          </dl>

          <div style="margin-top: 16px">
            <ErrorBanner :message="retryError" />
            <div v-if="retrySuccess" class="success-banner" style="margin-bottom: 8px">
              {{ retrySuccess }}
            </div>
            <button
              class="btn-primary"
              :disabled="isRetryDisabled"
              @click="retry"
            >
              {{ retrying ? 'Re-enqueuing...' : 'Retry Delivery' }}
            </button>
            <span v-if="delivery.status === 'delivered'" class="text-muted" style="margin-left: 8px; font-size: 12px">
              Already delivered
            </span>
          </div>
        </section>

        <!-- Payload -->
        <section class="card">
          <h2 class="section-title">Payload</h2>
          <pre class="code-block">{{ prettyPayload }}</pre>
        </section>
      </div>

      <!-- Attempt history (from webhook_delivery_attempts table) -->
      <section class="card" style="margin-top: 20px">
        <h2 class="section-title">Attempt History</h2>
        <div
          v-if="!delivery.attempt_history || delivery.attempt_history.length === 0"
          class="text-muted"
        >
          No attempts yet.
        </div>
        <table v-else>
          <thead>
            <tr>
              <th>#</th>
              <th>HTTP Status</th>
              <th>Error</th>
              <th>Attempted At</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in delivery.attempt_history" :key="a.id">
              <td>{{ a.attempt_number }}</td>
              <td>
                <span v-if="a.http_status">{{ a.http_status }}</span>
                <span v-else class="text-muted">—</span>
              </td>
              <td class="text-muted" style="max-width: 320px; word-break: break-word">
                {{ a.error ?? '—' }}
              </td>
              <td class="text-muted">{{ formatDate(a.attempted_at) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<style scoped>
.back-link {
  margin-bottom: 20px;
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 20px;
}

.section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 14px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

@media (max-width: 768px) {
  .grid-2 {
    grid-template-columns: 1fr;
  }
}

.meta-list {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 16px;
}

dt {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  align-self: center;
}

dd {
  font-size: 13px;
}

.code-block {
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  padding: 14px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
