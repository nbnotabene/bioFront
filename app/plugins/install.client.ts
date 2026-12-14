import { listenForInstallPrompt } from '~/composables/useInstallApp'

// The browser may offer installing the app (beforeinstallprompt) before the menu is mounted.
export default defineNuxtPlugin(() => {
  listenForInstallPrompt()
})
