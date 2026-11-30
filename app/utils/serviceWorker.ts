// Service worker updates for the installed app (PWA).
//
// Every deploy ships a new sw.js (build id stamped in at generate time). Browsers only look for
// it on navigation, and an installed app is mostly resumed from the background, not navigated.
// So we also check when the app becomes visible and when loading data fails. A new worker takes
// over at once (skipWaiting + clients.claim in sw.js), and the page then reloads once onto the
// new build (see sw.client.ts).

/** Asks the browser to fetch sw.js and install it if it changed. Safe to call anywhere. */
export function checkForAppUpdate (): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve()
  return navigator.serviceWorker.getRegistration()
    .then(registration => registration?.update())
    .then(() => undefined, () => undefined)
}
