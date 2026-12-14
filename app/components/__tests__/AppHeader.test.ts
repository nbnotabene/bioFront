import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import AppHeader from '../AppHeader.vue'
import { resetInstallApp, useInstallApp } from '~/composables/useInstallApp'

/** The current route as useRouter() gives it; returns router.replace's mock. */
function withRoute (route: { path: string, query: Record<string, string | null>, hash: string }) {
  const replace = vi.fn()
  ;(globalThis as any).useRouter = () => ({ currentRoute: { value: route }, replace })
  return replace
}

describe('AppHeader: "Hent Svaneke Bio som app"', () => {
  beforeEach(() => {
    resetInstallApp()
    withRoute({ path: '/', query: {}, hash: '' })
  })

  it('shows how to install by hand when the browser has no install dialog', async () => {
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.install-help').exists()).toBe(false)
    await wrapper.find('#install-app').trigger('click')
    await flushPromises()
    expect(wrapper.find('.install-help').exists()).toBe(true)
    await wrapper.find('.install-help-ok').trigger('click')
    expect(wrapper.find('.install-help').exists()).toBe(false)
  })

  it('is not in the menu of the installed app', async () => {
    useInstallApp().installed.value = true
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('#install-app').exists()).toBe(false)
  })
  it('opens the help box at once from a ?install link, and drops it from the address', async () => {
    const replace = withRoute({ path: '/arr/1', query: { install: null, x: '1' }, hash: '#top' })
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.install-help').exists()).toBe(true)
    expect(replace).toHaveBeenCalledWith({ path: '/arr/1', query: { x: '1' }, hash: '#top' })
  })

  it('keeps the help box shut without ?install', async () => {
    withRoute({ path: '/', query: { x: '1' }, hash: '' })
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.install-help').exists()).toBe(false)
  })

  it('opens the browser\'s install dialog from the help box\'s "Installér" button', async () => {
    withRoute({ path: '/', query: { install: '' }, hash: '' })
    const { listenForInstallPrompt } = await import('~/composables/useInstallApp')
    listenForInstallPrompt()
    const event = new Event('beforeinstallprompt', { cancelable: true }) as any
    event.prompt = vi.fn(() => Promise.resolve())
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    window.dispatchEvent(event)
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    await wrapper.find('.install-help-install').trigger('click')
    await flushPromises()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(wrapper.find('.install-help').exists()).toBe(false)
  })
})
