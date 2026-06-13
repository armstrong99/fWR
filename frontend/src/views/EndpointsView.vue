<script setup lang="ts">
import { ref, reactive } from 'vue'
import { endpointsApi } from '@/api/endpoints'
import { eventsApi } from '@/api/events'
import type { WebhookEndpoint } from '@/types'
import StatusBadge from '@/components/StatusBadge.vue'
import ErrorBanner from '@/components/ErrorBanner.vue'

// --- Endpoint list ---
const clientIdFilter = ref('')
const endpoints = ref<WebhookEndpoint[]>([])
const listError = ref<string | null>(null)
const listLoading = ref(false)

async function fetchEndpoints() {
  if (!clientIdFilter.value.trim()) return
  listLoading.value = true
  listError.value = null
  try {
    const res = await endpointsApi.list(clientIdFilter.value.trim())
    endpoints.value = res.data
  } catch (err: unknown) {
    listError.value = extractError(err)
  } finally {
    listLoading.value = false
  }
}

async function deactivate(id: string) {
  try {
    await endpointsApi.deactivate(id)
    endpoints.value = endpoints.value.map((e) => (e.id === id ? { ...e, is_active: false } : e))
  } catch (err: unknown) {
    listError.value = extractError(err)
  }
}

// --- Register form ---
const form = reactive({
  client_id: '',
  url: '',
  secret: '',
  event_types: '',
})
const formError = ref<string | null>(null)
const formSuccess = ref<string | null>(null)
const formLoading = ref(false)

async function registerEndpoint() {
  formError.value = null
  formSuccess.value = null
  formLoading.value = true
  try {
    await endpointsApi.create({
      client_id: form.client_id.trim(),
      url: form.url.trim(),
      secret: form.secret,
      event_types: form.event_types
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    formSuccess.value = 'Endpoint registered successfully!'
    form.client_id = ''
    form.url = ''
    form.secret = ''
    form.event_types = ''
    if (clientIdFilter.value) fetchEndpoints()
  } catch (err: unknown) {
    formError.value = extractError(err)
  } finally {
    formLoading.value = false
  }
}

// --- Event fire form ---
const eventForm = reactive({
  client_id: '',
  event_type: '',
  payload: '{\n  "amount": 100,\n  "currency": "USD"\n}',
})
const eventError = ref<string | null>(null)
const eventSuccess = ref<string | null>(null)
const eventLoading = ref(false)

async function fireEvent() {
  eventError.value = null
  eventSuccess.value = null
  eventLoading.value = true
  try {
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(eventForm.payload)
    } catch {
      eventError.value = 'Payload must be valid JSON'
      return
    }
    const res = await eventsApi.fire({
      client_id: eventForm.client_id.trim(),
      event_type: eventForm.event_type.trim(),
      payload: parsed,
    })
    eventSuccess.value = `Accepted — ${res.data.queued} delivery job(s) enqueued`
  } catch (err: unknown) {
    eventError.value = extractError(err)
  } finally {
    eventLoading.value = false
  }
}

function extractError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    if (typeof e['error'] === 'string') return e['error']
    if (Array.isArray(e['messages'])) {
      return (e['messages'] as Array<{ message: string }>).map((m) => m.message).join('; ')
    }
  }
  return 'An unexpected error occurred'
}

function formatDate(s: string) {
  return new Date(s).toLocaleString()
}
</script>

<template>
  <div class="page">
    <h1 class="page-title">Endpoints</h1>

    <div class="two-col">
      <!-- Register form -->
      <section class="card">
        <h2 class="section-title">Register Endpoint</h2>
        <form @submit.prevent="registerEndpoint" class="form">
          <div class="form-group">
            <label>Client ID</label>
            <input v-model="form.client_id" placeholder="acme-corp" required />
          </div>
          <div class="form-group">
            <label>HTTPS URL</label>
            <input v-model="form.url" type="url" placeholder="https://your-app.com/webhook" required />
          </div>
          <div class="form-group">
            <label>HMAC Secret</label>
            <input v-model="form.secret" type="password" placeholder="min 8 chars" required />
          </div>
          <div class="form-group">
            <label>Event Types (comma-separated)</label>
            <input v-model="form.event_types" placeholder="payment.completed, kyc.approved" required />
          </div>
          <ErrorBanner :message="formError" />
          <div v-if="formSuccess" class="success-banner">{{ formSuccess }}</div>
          <button type="submit" class="btn-primary" :disabled="formLoading">
            {{ formLoading ? 'Registering...' : 'Register' }}
          </button>
        </form>
      </section>

      <!-- Fire event form -->
      <section class="card">
        <h2 class="section-title">Fire Test Event</h2>
        <form @submit.prevent="fireEvent" class="form">
          <div class="form-group">
            <label>Client ID</label>
            <input v-model="eventForm.client_id" placeholder="acme-corp" required />
          </div>
          <div class="form-group">
            <label>Event Type</label>
            <input v-model="eventForm.event_type" placeholder="payment.completed" required />
          </div>
          <div class="form-group">
            <label>Payload (JSON)</label>
            <textarea v-model="eventForm.payload" rows="5" required />
          </div>
          <ErrorBanner :message="eventError" />
          <div v-if="eventSuccess" class="success-banner">{{ eventSuccess }}</div>
          <button type="submit" class="btn-primary" :disabled="eventLoading">
            {{ eventLoading ? 'Firing...' : 'Fire Event' }}
          </button>
        </form>
      </section>
    </div>

    <!-- Endpoint list -->
    <section class="card" style="margin-top: 24px">
      <div class="section-header">
        <h2 class="section-title">Endpoint List</h2>
        <div class="search-row">
          <input
            v-model="clientIdFilter"
            placeholder="Filter by client_id"
            style="max-width: 240px"
            @keydown.enter="fetchEndpoints"
          />
          <button class="btn-ghost" @click="fetchEndpoints" :disabled="listLoading">
            {{ listLoading ? 'Loading...' : 'Search' }}
          </button>
        </div>
      </div>
      <ErrorBanner :message="listError" />
      <div v-if="!clientIdFilter" class="text-muted" style="padding: 16px 0">
        Enter a client_id and click Search.
      </div>
      <div v-else-if="endpoints.length === 0 && !listLoading" class="text-muted" style="padding: 16px 0">
        No endpoints found.
      </div>
      <table v-else>
        <thead>
          <tr>
            <th>URL</th>
            <th>Event Types</th>
            <th>Status</th>
            <th>Created At</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="ep in endpoints" :key="ep.id">
            <td class="mono">{{ ep.url }}</td>
            <td>
              <span
                v-for="t in ep.event_types"
                :key="t"
                class="badge badge-info"
                style="margin-right: 4px"
              >{{ t }}</span>
            </td>
            <td><StatusBadge :status="ep.is_active" type="endpoint" /></td>
            <td class="text-muted">{{ formatDate(ep.created_at) }}</td>
            <td>
              <button
                v-if="ep.is_active"
                class="btn-danger"
                @click="deactivate(ep.id)"
              >
                Deactivate
              </button>
              <span v-else class="text-muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style scoped>
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

@media (max-width: 768px) {
  .two-col {
    grid-template-columns: 1fr;
  }
}

.section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 16px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.search-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
