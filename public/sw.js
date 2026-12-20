// Replaced with Nuxt's build id at `nuxi generate` (see nuxt.config.ts), so every deploy ships a
// byte-different sw.js: the browser installs it, and `activate` drops the previous build's
// app-shell/JS cache. (In `nuxt dev` the placeholder stays, which works too.)
const BUILD_ID = '__BUILD_ID__';
const CACHE_NAME = `biofront-${BUILD_ID}`;
// Not per build: an offline relaunch right after an update can still show the last programme.
const API_CACHE_NAME = 'biofront-api-v3';
const NETWORK_TIMEOUT_MS = 8000;
// Set on an API response served from API_CACHE_NAME because biofilm couldn't be reached, so the
// page knows its programme is an offline copy and retries later (see useBiofilm.ts).
const OFFLINE_HEADER = 'X-Biofront-Offline';
const IMAGE_CACHE_NAME = 'biofront-images-v1';

// Static assets to pre-cache on SW install
const PRECACHE_ASSETS = [
  '/',
  '/favicon.ico',
  '/robots.txt',
  '/img/biologo.png',
  '/img/facebook.png',
  '/img/kultunaut.png',
  '/img/megafon.png'
];

// 1. Install Event: Cache critical app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of PRECACHE_ASSETS) {
        try {
          await cache.add(asset);
        } catch (err) {
          console.warn('[SW] Could not pre-cache asset:', asset, err);
        }
      }
    })
  );
  self.skipWaiting();
});

// 2. Activate Event: Cleanup stale caches
self.addEventListener('activate', (event) => {
  const allowedCaches = [CACHE_NAME, API_CACHE_NAME, IMAGE_CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => !allowedCaches.includes(name))
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Listen for skipWaiting command from client
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// 3. Fetch Event Routing Strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and chrome-extension / non-http requests
  if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // A. biofilm API calls (tools.nbinfo.eu/biofilm, or a same-origin /biofilm proxy) -> Network-First (fallback to API cache)
  // Essential so movie listings and showtimes are always up-to-date online. Only a JSON 200 counts:
  // with biofilm down, the proxy (nginx 502, Cloudflare 52x) still answers, and that error page must
  // not replace the cached programme.
  if (url.pathname.startsWith('/biofilm/')) {
    event.respondWith(networkFirst(request, API_CACHE_NAME, isApiData, true));
    return;
  }

  // B. Media & Images (posters, TMDB, local images) -> Cache-First
  if (
    request.destination === 'image' ||
    url.hostname.includes('tmdb.org') ||
    url.pathname.match(/\.(png|jpg|jpeg|svg|webp|ico|gif)$/i)
  ) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE_NAME));
    return;
  }

  // C. Static CSS, JS, Google Fonts -> Stale-While-Revalidate
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com')
  ) {
    event.respondWith(staleWhileRevalidate(request, CACHE_NAME));
    return;
  }

  // D. HTML Page Navigation -> Network-First with Fallback to Cached Root Shell
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, CACHE_NAME));
    return;
  }

  // Default: Network-First
  event.respondWith(networkFirst(request, CACHE_NAME));
});

function isApiData(response) {
  return response.ok && (response.headers.get('content-type') || '').includes('json');
}

// A server error (e.g. a 502 from a proxy whose backend is down) is no better than no answer.
// A 404 is kept: statichost serves the app as 404.html for film pages newer than the last build.
function isNotServerError(response) {
  return response.status < 500;
}

// Strategy: Network-First
// A hanging request (no response, no error) is treated as a failure after NETWORK_TIMEOUT_MS,
// and so is a response `usable` rejects: we fall back to the cache instead of showing an error.
// Only usable responses are cached. With `markOffline`, a cached copy carries OFFLINE_HEADER.
async function networkFirst(request, cacheName, usable = isNotServerError, markOffline = false) {
  let networkResponse;
  let networkError;
  try {
    networkResponse = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Network timeout')), NETWORK_TIMEOUT_MS))
    ]);
    if (usable(networkResponse)) {
      if (networkResponse.ok) {
        const cache = await caches.open(cacheName);
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    }
  } catch (error) {
    networkError = error;
  }

  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return markOffline ? withOfflineHeader(cachedResponse) : cachedResponse;
  }
  if (request.mode === 'navigate') {
    const appShell = await caches.match('/');
    if (appShell) return appShell;
  }
  if (networkResponse) return networkResponse;
  throw networkError;
}

async function withOfflineHeader(response) {
  const headers = new Headers(response.headers);
  headers.set(OFFLINE_HEADER, '1');
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers });
}

// Strategy: Cache-First
async function cacheFirst(request, cacheName) {
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    return new Response('Resource unavailable offline', {
      status: 503,
      statusText: 'Service Unavailable'
    });
  }
}

// Strategy: Stale-While-Revalidate
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  const fetchPromise = fetch(request).then((networkResponse) => {
    if (networkResponse && networkResponse.ok) {
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  }).catch(() => cachedResponse);

  return cachedResponse || fetchPromise;
}
