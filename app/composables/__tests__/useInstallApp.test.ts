import { describe, it, expect, beforeEach, vi } from 'vitest'
import { detectPlatform, listenForInstallPrompt, resetInstallApp, useInstallApp } from '../useInstallApp'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const LINUX_FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

function installPromptEvent (outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as any
  event.prompt = vi.fn(() => Promise.resolve())
  event.userChoice = Promise.resolve({ outcome })
  return event
}

describe('detectPlatform', () => {
  it('knows iPhone, Android and desktop', () => {
    expect(detectPlatform(IPHONE)).toBe('ios')
    expect(detectPlatform(ANDROID)).toBe('android')
    expect(detectPlatform(WINDOWS)).toBe('desktop')
    expect(detectPlatform(LINUX_FIREFOX)).toBe('desktop')
  })

  it('tells Safari on a Mac (Føj til Dock) from other browsers on a Mac', () => {
    expect(detectPlatform(IPAD, 'MacIntel', 0)).toBe('mac-safari')
    expect(detectPlatform(MAC_CHROME, 'MacIntel', 0)).toBe('desktop')
  })

  it('takes an iPad asking for the desktop site (Mac with touch) for iOS', () => {
    expect(detectPlatform(IPAD, 'MacIntel', 5)).toBe('ios')
  })
})

describe('useInstallApp', () => {
  beforeEach(() => resetInstallApp())

  it('has no install dialog to open before the browser offers one', async () => {
    listenForInstallPrompt()
    const { canPrompt, promptInstall } = useInstallApp()
    expect(canPrompt.value).toBe(false)
    expect(await promptInstall()).toBe(false)
  })

  it('keeps the browser\'s offer and opens its dialog once', async () => {
    listenForInstallPrompt()
    const event = installPromptEvent('accepted')
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)

    const { canPrompt, installed, promptInstall } = useInstallApp()
    expect(canPrompt.value).toBe(true)
    expect(await promptInstall()).toBe(true)
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(installed.value).toBe(true)
    expect(canPrompt.value).toBe(false)
  })

  it('takes over an offer that came before the app started', () => {
    const event = installPromptEvent('accepted')
    ;(window as any).__installPrompt = event
    listenForInstallPrompt()
    expect(useInstallApp().canPrompt.value).toBe(true)
    expect((window as any).__installPrompt).toBeUndefined()
  })

  it('stays not installed when the dialog is dismissed', async () => {
    listenForInstallPrompt()
    window.dispatchEvent(installPromptEvent('dismissed'))
    const { installed, promptInstall } = useInstallApp()
    expect(await promptInstall()).toBe(true)
    expect(installed.value).toBe(false)
  })

  it('on a computer, can install only when the browser offers it', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(LINUX_FIREFOX)
    listenForInstallPrompt()
    const { canInstall } = useInstallApp()
    expect(canInstall.value).toBe(false)
    window.dispatchEvent(installPromptEvent('accepted'))
    expect(canInstall.value).toBe(true)
    vi.restoreAllMocks()
  })

  it('on a phone, can install by hand without an offer, but not once installed', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE)
    listenForInstallPrompt()
    const { canInstall, installed } = useInstallApp()
    expect(canInstall.value).toBe(true)
    installed.value = true
    expect(canInstall.value).toBe(false)
    vi.restoreAllMocks()
  })

  it('counts as installed after appinstalled', () => {
    listenForInstallPrompt()
    window.dispatchEvent(new Event('appinstalled'))
    expect(useInstallApp().installed.value).toBe(true)
  })
})
