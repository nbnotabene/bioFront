// "Hent som app": install the site as an app (PWA) from the menu.
//
// Chromium browsers (Chrome, Edge, Samsung Internet; Android and desktop) fire beforeinstallprompt
// when the site can be installed. We keep that event and call prompt() when the menu item is
// clicked, which opens the browser's own install dialog. Safari (iOS, iPadOS, macOS) and Firefox
// have no such API, so there the menu item shows how to do it by hand (InstallAppHelp.vue).
//
// beforeinstallprompt can fire before the app has started: an inline script in the page head
// (nuxt.config.ts) keeps it as window.__installPrompt, plugins/install.client.ts takes it over
// and listens from then on, and the state lives at module level.

import { computed, ref, shallowRef } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt (): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallPlatform = 'ios' | 'android' | 'desktop'

const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)
const installed = ref(false)
let listening = false

/** iPhone/iPad (an iPad asks for the desktop site, so it says "Macintosh" but has touch), Android, or else desktop. */
export function detectPlatform (userAgent: string, platform = '', maxTouchPoints = 0): InstallPlatform {
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios'
  if ((platform === 'MacIntel' || /macintosh/i.test(userAgent)) && maxTouchPoints > 1) return 'ios'
  if (/android/i.test(userAgent)) return 'android'
  return 'desktop'
}

/** True when the page runs as the installed app rather than in a browser tab. */
export function isStandalone (): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

/** Starts listening for the browser's install offer and for the app being installed. Call once, client-side. */
export function listenForInstallPrompt (): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  installed.value = isStandalone()
  const early = (window as any).__installPrompt as BeforeInstallPromptEvent | undefined
  if (early) {
    deferredPrompt.value = early
    delete (window as any).__installPrompt
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // no mini-infobar: the menu item offers it instead
    deferredPrompt.value = e as BeforeInstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installed.value = true
    deferredPrompt.value = null
  })
}

export function useInstallApp () {
  const platform = computed<InstallPlatform>(() =>
    typeof navigator === 'undefined'
      ? 'desktop'
      : detectPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints))

  /** Opens the browser's install dialog if it offered one. False when it didn't: show InstallAppHelp instead. */
  async function promptInstall (): Promise<boolean> {
    const event = deferredPrompt.value
    if (!event) return false
    deferredPrompt.value = null // a prompt can be shown only once
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === 'accepted') installed.value = true
    return true
  }

  return {
    installed,
    canPrompt: computed(() => !!deferredPrompt.value),
    platform,
    promptInstall,
  }
}

/** For tests: forget the module-level state. */
export function resetInstallApp (): void {
  deferredPrompt.value = null
  installed.value = false
  listening = false
}
