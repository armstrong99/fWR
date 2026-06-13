import { ref, onUnmounted } from 'vue'

export function usePolling(fn: () => Promise<void>, intervalMs: number) {
  const lastRefreshed = ref<Date | null>(null)
  let intervalId: ReturnType<typeof setInterval> | null = null

  async function tick() {
    await fn()
    lastRefreshed.value = new Date()
  }

  function start() {
    tick()
    intervalId = setInterval(tick, intervalMs)
  }

  function stop() {
    if (intervalId !== null) {
      clearInterval(intervalId)
      intervalId = null
    }
  }

  onUnmounted(stop)

  return { lastRefreshed, start, stop }
}
