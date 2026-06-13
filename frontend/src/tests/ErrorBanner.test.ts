import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ErrorBanner from '@/components/ErrorBanner.vue'

describe('ErrorBanner', () => {
  it('renders nothing when message is null', () => {
    const wrapper = mount(ErrorBanner, { props: { message: null } })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('renders the error message when provided', () => {
    const wrapper = mount(ErrorBanner, { props: { message: 'Something went wrong' } })
    const alert = wrapper.find('[role="alert"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toBe('Something went wrong')
  })

  it('updates when message prop changes', async () => {
    const wrapper = mount(ErrorBanner, { props: { message: null } })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.setProps({ message: 'New error' })
    expect(wrapper.find('[role="alert"]').text()).toBe('New error')
  })
})
