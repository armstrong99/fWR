import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusBadge from '@/components/StatusBadge.vue'

describe('StatusBadge — delivery statuses', () => {
  const cases: Array<[string, string]> = [
    ['delivered', 'badge-success'],
    ['pending', 'badge-info'],
    ['delivering', 'badge-info'],
    ['failed', 'badge-warning'],
    ['abandoned', 'badge-danger'],
  ]

  for (const [status, expectedClass] of cases) {
    it(`applies ${expectedClass} for status "${status}"`, () => {
      const wrapper = mount(StatusBadge, { props: { status } })
      expect(wrapper.find('span').classes()).toContain(expectedClass)
      expect(wrapper.text()).toBe(status)
    })
  }
})

describe('StatusBadge — endpoint type', () => {
  it('shows "Active" with badge-success for true', () => {
    const wrapper = mount(StatusBadge, { props: { status: true, type: 'endpoint' } })
    expect(wrapper.find('span').classes()).toContain('badge-success')
    expect(wrapper.text()).toBe('Active')
  })

  it('shows "Inactive" with badge-muted for false', () => {
    const wrapper = mount(StatusBadge, { props: { status: false, type: 'endpoint' } })
    expect(wrapper.find('span').classes()).toContain('badge-muted')
    expect(wrapper.text()).toBe('Inactive')
  })
})
