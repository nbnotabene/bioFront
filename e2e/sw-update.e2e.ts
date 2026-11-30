import { test, expect } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { tmpdir } from 'node:os'

// A new deploy must reach an installed app that is only resumed, never reloaded: on resume it
// fetches the changed sw.js, the new worker takes over, the page reloads once, and the old
// build's cache is dropped.
//
// A browser fetches sw.js for updates outside Playwright's request interception, so instead of
// a deployed site this serves a copy of the local build (.output/public) and really changes
// sw.js on disk. The programme itself isn't checked (biofilm isn't reachable from localhost).

const BUILD = '.output/public'
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
}

let dir: string
let server: Server
let origin: string

test.beforeAll(async () => {
  test.skip(!existsSync(join(BUILD, 'sw.js')), `needs a build in ${BUILD} (npx nuxi generate)`)
  dir = await mkdtemp(join(tmpdir(), 'biofront-sw-'))
  await cp(BUILD, dir, { recursive: true })
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url!, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    const candidates = [join(dir, path), join(dir, path, 'index.html'), join(dir, '200.html')]
    for (const file of candidates) {
      try {
        const body = await readFile(file)
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
        return res.end(body)
      } catch {}
    }
    res.writeHead(404).end()
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  origin = `http://localhost:${typeof address === 'object' && address ? address.port : 0}`
})

test.afterAll(async () => {
  server?.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

test('a new deploy reaches a resumed app: one reload onto the new build, old cache dropped', async ({ page }) => {
  await page.goto(origin + '/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const shellCache = (names: string[]) => names.find(name => /^biofront-(?!api-|images-)/.test(name))
  const oldShell = shellCache(await page.evaluate(() => caches.keys()))
  expect(oldShell).toBeTruthy()

  // "Deploy": same site, sw.js with another build id.
  const swFile = join(dir, 'sw.js')
  await writeFile(swFile, (await readFile(swFile, 'utf8')).replace(/const BUILD_ID = '[^']*'/, "const BUILD_ID = 'e2e-next-build'"))

  let loads = 0
  page.on('load', () => loads++)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) // app resumed
  await expect.poll(() => loads, { timeout: 20_000 }).toBe(1)
  await expect.poll(() => page.evaluate(() => caches.keys())).toContain('biofront-e2e-next-build')
  expect(await page.evaluate(() => caches.keys())).not.toContain(oldShell)

  // No reload loop once the new worker is in control.
  await page.waitForTimeout(3000)
  expect(loads).toBe(1)
})
