// "Hent som app": install the site as an app (PWA) from the menu.
//
// Chromium browsers (Chrome, Edge, Samsung Internet; Android and desktop) fire beforeinstallprompt
// when the site can be installed. We keep that event and call prompt() when the menu item is
// clicked, which opens the browser's own install dialog. Safari (iOS, iPadOS, macOS) and Firefox
// on Android have no such API but can install by hand, so there the menu item shows how
// (InstallAppHelp.vue). On a computer, other than Safari on a Mac, it's offered only when the
// browser offers installing: Firefox can't install sites, and Chrome/Edge don't offer it when the
// app is installed already.
//
// beforeinstallprompt can fire before the app has started: an inline script in the page head
// (nuxt.config.ts) keeps it as window.__installPrompt, plugins/install.client.ts takes it over
// and listens from then on, and the state lives at module level.

import { computed, ref, shallowRef } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt (): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallPlatform = 'ios' | 'android' | 'mac-safari' | 'desktop'

const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)
const installed = ref(false)
let listening = false

/** iPhone/iPad (an iPad asks for the desktop site, so it says "Macintosh" but has touch), Android, Safari on a Mac, or else desktop. */
export function detectPlatform (userAgent: string, platform = '', maxTouchPoints = 0): InstallPlatform {
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios'
  if ((platform === 'MacIntel' || /macintosh/i.test(userAgent)) && maxTouchPoints > 1) return 'ios'
  if (/android/i.test(userAgent)) return 'android'
  if (/macintosh/i.test(userAgent) && /safari/i.test(userAgent) && !/chrome|chromium|edg|firefox|opr/i.test(userAgent)) return 'mac-safari'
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

  const canPrompt = computed(() => !!deferredPrompt.value)

  return {
    installed,
    canPrompt,
    /** Whether "Hent som app" can do anything here: the browser's install dialog, or a how-to that works. */
    canInstall: computed(() => !installed.value && (canPrompt.value || platform.value !== 'desktop')),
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
