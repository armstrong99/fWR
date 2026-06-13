import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { usePolling } from '@/composables/usePolling'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function makeComponent(fn: () => Promise<void>, intervalMs: number) {
  return defineComponent({
    setup() {
      return usePolling(fn, intervalMs)
    },
    template: '<div></div>',
  })
}

describe('usePolling', () => {
  it('calls fn immediately on start', async () => {
    const fn = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(makeComponent(fn, 5000))
    wrapper.vm.start()
    await nextTick()
    expect(fn).toHaveBeenCalledOnce()
  })

  it('calls fn again after interval elapses', async () => {
    const fn = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(makeComponent(fn, 5000))
    wrapper.vm.start()
    await nextTick()
    expect(fn).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('updates lastRefreshed after each call', async () => {
    const fn = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(makeComponent(fn, 5000))
    expect(wrapper.vm.lastRefreshed).toBeNull()
    wrapper.vm.start()
    await nextTick()
    expect(wrapper.vm.lastRefreshed).toBeInstanceOf(Date)
  })

  it('stops polling on stop()', async () => {
    const fn = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(makeComponent(fn, 5000))
    wrapper.vm.start()
    await nextTick()
    wrapper.vm.stop()
    vi.advanceTimersByTime(15000)
    await nextTick()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('cleans up interval on unmount', async () => {
    const fn = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(makeComponent(fn, 5000))
    wrapper.vm.start()
    await nextTick()
    wrapper.unmount()
    vi.advanceTimersByTime(15000)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
