<script setup lang="ts">
import type { DeliveryStatus } from '@/types'

const props = defineProps<{
  status: DeliveryStatus | boolean
  type?: 'delivery' | 'endpoint'
}>()

const badgeClass = computed(() => {
  if (props.type === 'endpoint') {
    return props.status ? 'badge badge-success' : 'badge badge-muted'
  }
  const map: Record<string, string> = {
    delivered: 'badge badge-success',
    pending: 'badge badge-info',
    delivering: 'badge badge-info',
    failed: 'badge badge-warning',
    abandoned: 'badge badge-danger',
  }
  return map[props.status as string] ?? 'badge badge-muted'
})

const label = computed(() => {
  if (props.type === 'endpoint') return props.status ? 'Active' : 'Inactive'
  return String(props.status)
})
</script>

<script lang="ts">
import { computed } from 'vue'
</script>

<template>
  <span :class="badgeClass">{{ label }}</span>
</template>
