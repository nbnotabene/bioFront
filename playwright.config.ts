import process from 'node:process'
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// End-to-end tests in a real browser, incl. phone emulation and the installed-app (PWA) paths:
// service worker, offline relaunch, resume after the 06:30 daily refresh.
//
//   npm run test:e2e                                     # against https://local.svanekebio.dk (develop)
//   E2E_BASE_URL=https://svanekebio.dk npm run test:e2e   # against prod
//
// They run against a deployed site, not a local server: a build only reaches biofilm from the
// origin it was built for (.output/public calls local.svanekebio.dk/biofilm, which CORS blocks
// from localhost).
// Data comes live from biofilm (whatever apiBase the build has), so the tests assert on
// structure, not on specific films.
const baseURL = process.env.E2E_BASE_URL || 'https://local.svanekebio.dk'

// Chromium's Local Network Access checks stay ON: on the server's LAN, tools.nbinfo.eu is a private address,
// and a site that fetches data from it fails for Chrome users there. Disabling the checks once hid that bug.

// WebKit (iPhone) needs its system libs; skip it where it can't start unless asked for explicitly.
const webkitWanted = process.env.E2E_WEBKIT === '1' || (process.env.E2E_WEBKIT !== '0' && existsSync('/usr/lib/x86_64-linux-gnu/libavif.so.16'))

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    ...(webkitWanted ? [{ name: 'iphone', use: { ...devices['iPhone 14'] } }] : []),
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
})
