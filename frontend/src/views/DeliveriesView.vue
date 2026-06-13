<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { deliveriesApi } from '@/api/deliveries'
import { usePolling } from '@/composables/usePolling'
import type { WebhookDelivery } from '@/types'
import StatusBadge from '@/components/StatusBadge.vue'
import ErrorBanner from '@/components/ErrorBanner.vue'

const router = useRouter()

const deliveries = ref<WebhookDelivery[]>([])
const total = ref(0)
const page = ref(1)
const error = ref<string | null>(null)

const filters = reactive({
  endpoint_id: '',
  status: '',
})

async function fetchDeliveries() {
  error.value = null
  try {
    const res = await deliveriesApi.list({
      endpoint_id: filters.endpoint_id || undefined,
      status: filters.status || undefined,
      page: page.value,
      limit: 20,
    })
    deliveries.value = res.data.data
    total.value = res.data.meta.total
  } catch (err: unknown) {
    error.value = extractError(err)
  }
}

const { lastRefreshed, start } = usePolling(fetchDeliveries, 5000)

onMounted(start)

function applyFilters() {
  page.value = 1
  fetchDeliveries()
}

function openDetail(id: string) {
  router.push({ name: 'delivery-detail', params: { id } })
}

function extractError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    if (typeof e['error'] === 'string') return e['error']
  }
  return 'Failed to load deliveries'
}

function formatDate(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleString()
}

function truncate(s: string, len = 8) {
  return s.slice(0, len) + '...'
}
</script>

<template>
  <div class="page">
    <div class="page-header">
      <h1 class="page-title" style="margin-bottom: 0">Deliveries</h1>
      <span class="last-refreshed text-muted">
        Last refreshed:
        {{ lastRefreshed ? lastRefreshed.toLocaleTimeString() : 'never' }}
      </span>
    </div>

    <!-- Filters -->
    <section class="card filters-card">
      <div class="filters-row">
        <div class="form-group" style="flex: 1">
          <label>Endpoint ID</label>
          <input v-model="filters.endpoint_id" placeholder="Filter by endpoint UUID" />
        </div>
        <div class="form-group" style="flex: 0 0 160px">
          <label>Status</label>
          <select v-model="filters.status">
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="delivering">Delivering</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="abandoned">Abandoned</option>
          </select>
        </div>
        <button class="btn-primary" style="align-self: flex-end" @click="applyFilters">
          Apply
        </button>
      </div>
    </section>

    <ErrorBanner :message="error" />

    <section class="card" style="margin-top: 16px">
      <div v-if="deliveries.length === 0" class="text-muted" style="padding: 16px 0">
        No deliveries found.
      </div>
      <table v-else>
        <thead>
          <tr>
            <th>ID</th>
            <th>Event Type</th>
            <th>Endpoint URL</th>
            <th>Status</th>
            <th>Attempts</th>
            <th>Last HTTP</th>
            <th>Next Attempt</th>
            <th>Updated At</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="d in deliveries"
            :key="d.id"
            class="clickable-row"
            @click="openDetail(d.id)"
          >
            <td class="mono">{{ truncate(d.id) }}</td>
            <td>{{ d.event_type }}</td>
            <td class="mono url-cell">{{ d.endpoint?.url ?? d.endpoint_id }}</td>
            <td><StatusBadge :status="d.status" /></td>
            <td>{{ d.attempts }}</td>
            <td>{{ d.last_http_status ?? '—' }}</td>
            <td class="text-muted">{{ formatDate(d.next_attempt_at) }}</td>
            <td class="text-muted">{{ formatDate(d.updated_at) }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Pagination -->
      <div v-if="total > 20" class="pagination">
        <button
          class="btn-ghost"
          :disabled="page <= 1"
          @click="page--; fetchDeliveries()"
        >
          ← Prev
        </button>
        <span class="text-muted">Page {{ page }}</span>
        <button
          class="btn-ghost"
          :disabled="page * 20 >= total"
          @click="page++; fetchDeliveries()"
        >
          Next →
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.last-refreshed {
  font-size: 12px;
}

.filters-card {
  padding: 16px 20px;
}

.filters-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.clickable-row {
  cursor: pointer;
}

.clickable-row:hover td {
  background: var(--color-surface-2);
}

.url-cell {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pagination {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0 0;
  justify-content: center;
}
</style>
