import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import AppHeader from '../AppHeader.vue'
import { resetInstallApp, useInstallApp } from '~/composables/useInstallApp'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const LINUX_FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'

function installPromptEvent () {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as any
  event.prompt = vi.fn(() => Promise.resolve())
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  return event
}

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
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE)
  })

  afterEach(() => vi.restoreAllMocks())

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

  it('is not in the menu on a computer whose browser doesn\'t offer installing (Firefox on Linux)', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(LINUX_FIREFOX)
    withRoute({ path: '/', query: { install: null }, hash: '' })
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('#install-app').exists()).toBe(false)
    expect(wrapper.find('.install-help').exists()).toBe(false) // nor from a ?install link
  })

  it('on a computer, shows up when the browser offers installing, and a ?install link waits for that', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(LINUX_FIREFOX)
    withRoute({ path: '/', query: { install: null }, hash: '' })
    const { listenForInstallPrompt } = await import('~/composables/useInstallApp')
    listenForInstallPrompt()
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    window.dispatchEvent(installPromptEvent())
    await wrapper.vm.$nextTick()
    expect(wrapper.find('#install-app').exists()).toBe(true)
    expect(wrapper.find('.install-help-install').exists()).toBe(true)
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
    const event = installPromptEvent()
    window.dispatchEvent(event)
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    await wrapper.find('.install-help-install').trigger('click')
    await flushPromises()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(wrapper.find('.install-help').exists()).toBe(false)
  })
})
