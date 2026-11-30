import { checkForAppUpdate } from '~/utils/serviceWorker'

export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return

  // Reload once when a new build's worker takes over a page an older worker controlled. A first
  // install (no previous controller) also fires controllerchange because of clients.claim(), but
  // that page is already the current build, so it isn't reloaded.
  let hadController = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloading) {
      reloading = true
      window.location.reload()
    }
    hadController = true
  })

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(registration => console.log('[SW] Registered with scope:', registration.scope))
      .catch(error => console.error('[SW] Registration failed:', error))
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)

  // An installed app resumed from the background doesn't navigate, so the browser won't look for
  // a new sw.js by itself.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForAppUpdate()
  })
})
