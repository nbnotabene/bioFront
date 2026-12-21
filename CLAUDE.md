# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

bioFront is the frontend for https://svanekebio.dk (Svaneke Bio, a cinema). It's a Nuxt 4 + Vue 3 (Composition API) + PrimeVue + Tailwind SPA that is **statically generated** (`npx nuxi generate`) but fetches all its data **client-side at runtime** from toolsapi's **biofilm** service (browsers use `https://local.svanekebio.dk/biofilm`, a GET-only proxy behind Cloudflare to `https://tools.nbinfo.eu/biofilm`; source at `/home/nb/www/toolsapi/services/biofilm`; it replaced the older `nbapi`). Nothing dynamic is baked into the build — the same static build artifact is deployed to both the dev and prod sites (see `deploy.md`).

This is a rewrite/port of an older Jinja-based site (`/home/nb/www/kultlib`) — the CSS classes, component structure, and visual design intentionally match that original (`/home/nb/www/kultlib/webroot/css/*.css` and a prior Vue+Vite prototype at `/home/nb/www/kultlib/frontend/vue/`).

## Commands

```bash
npm install
npm run dev          # dev server at http://192.168.1.71:3000 (fixed host/port in nuxt.config.ts)
npm test             # vitest run (all tests)
npx vitest run app/composables/__tests__/useFilmGroups.test.ts   # single test file
npm run test:e2e     # Playwright, phone emulation + installed-app (PWA) paths, against https://local.svanekebio.dk
E2E_BASE_URL=https://svanekebio.dk npm run test:e2e   # same tests against prod
npx nuxi generate     # static build -> .output/public (also symlinked as ./dist)
npx serve .output/public   # serve the static build locally
```

Override the API base without rebuilding:
```bash
NUXT_PUBLIC_BIOFILM_API_BASE=https://tools.nbinfo.eu/biofilm npm run dev
```

## Architecture

### Data flow: biofilm, not build-time content

There is no CMS/content layer in this repo. All film and info-page data comes from biofilm (GET only) via `app/composables/useBiofilm.ts` (`loadFilmakt`, `loadPages`), typed by the `Filmakt` and `Page` interfaces defined there. It keeps a module-level cache shared by all pages: one `/filmakt` request serves both the homepage and film pages (the film page finds its row by `arr_nr` in that list — there's no per-film request), one `/pages` request serves info pages; the cache is refetched once it's from before the latest 06:30 (`isStale` in `useDailyRefresh.ts`). Without a connection to biofilm nothing on screen is replaced: a failed refetch returns the last data instead, and so does the service worker (from `biofront-api-v3`, for any error, non-JSON or 5xx response, marked `X-Biofront-Offline: 1`); such an offline copy counts as stale (`filmaktIsOffline()`, `markLoaded(false)`), so it is retried at the next load/visibility check. Only with no data at all does a page show its error. The homepage also refetches (`loadFilmakt({ force: true })`) when it becomes visible again after 06:30. Pages call these in `onMounted`/`watch` (not `useAsyncData`/SSR fetch), track their own `loading`/`pending` ref, and render a not-found state on failure — see `app/pages/index.vue`, `app/pages/arr/[id].vue`, `app/pages/pages/[slug].vue` for the pattern.

Info pages are looked up by `fname` slug (e.g. `omBio.html` → route `/pages/omBio`), not by numeric id — `GET /pages/{id}` and `GET /filmakt/{arr_nr}` exist in the API but aren't used.

`nuxt.config.ts` has a `nitro:config` hook that fetches `/pages` and `/films` from biofilm at **build time** (always from an absolute URL: `BIOFILM_PRERENDER_BASE` or the default, regardless of the browser's `apiBase`) to populate `nitro.prerender.routes` (so `/arr/{arr_nr}` and `/pages/{slug}` routes exist as static files after `nuxi generate`), independent of the client-side runtime fetching described above. If biofilm is unreachable during a build, this fails soft (`failOnError: false`, try/catch with a warning) rather than failing the build.

Browsers must not fetch from `tools.nbinfo.eu` directly: on the server's LAN it resolves to a private IP (split-horizon DNS), and Chrome's Local Network Access check then blocks the request from the public site ("Kunne ikke hente programmet"; a cached programme can mask it). So prod depends on the `local.svanekebio.dk` vhost. The maillist sign-up (`useMaillist.ts`) likewise uses `https://local.svanekebio.dk/email`, where `nginx/biofront-email-proxy.conf` exposes only the two open sign-up endpoints.

### Film grouping by `ainfo_nr` / title fallback

Each `/filmakt` row is a single screening (one `arr_nr` = one date/time). Multiple screenings of the same film share an `ainfo_nr` (Kultunaut's event id). `app/composables/useFilmGroups.ts` groups rows so the homepage shows one card per film with all its showtimes, instead of one card per screening.

`ainfo_nr` is sometimes missing from the source data for a given film (seen for e.g. "Dobbeltspil"). `sameFilm()`/`groupFilmakt()` handle this with a fallback: rows sharing an `ainfo_nr` are always grouped by that; rows where **both** sides lack `ainfo_nr` are grouped by normalized (trimmed, lowercased) title instead; a row with an `ainfo_nr` is never merged into a title-only group. Untitled rows with no `ainfo_nr` each stay standalone. This same logic (`sameFilm`) is reused on the arrangement page (`arr/[id].vue`) to find and list all sibling showtimes of the film currently being viewed.

If touching this: grouping relies on biofilm's `/filmakt` exposing `ainfo_nr`; without it, grouping falls back to title-matching only.

### Past films (`/tidligere`)

`/filmakt` has only upcoming screenings, so the menu item "Tidligere/gamle film-visninger" uses `GET /films` (all screenings; `loadAllFilms`). `pastFilmGroups()` keeps the films with no screenings to come, sorted by their last screening, latest first, at most `ANTAL_GAMLE_FILM` films (`.env` at build time, default 8 in `nuxt.config.ts`). `/films` lacks the filmakt view's cleanups and TMDB data: `filmToFilmakt()` repeats the cleanups (keep it in step with `app/db.py` in biofilm), and the film page, which falls back to `/films` for an `arr_nr` not in `/filmakt`, gets TMDB data from `GET /tmdb/{ainfo_nr}`.

### Foromtale (the cinema's own review)

The film page shows "Læs foromtalen" (opens `ForomtaleDialog.vue`) only when there is a review. `app/composables/useForomtale.ts` finds the film's doc in toolsapi's blogs service (blog `biofilm`) by `source === "biofilm:<ainfo_nr>"` (not by slug), published docs only, and takes the markdown between `<!-- foromtale -->` and `<!-- /foromtale -->`. The text between `<!-- omtale -->` markers is Kultunaut/TMDB's, which the page shows already. Any failure means no link. Browsers go through `https://local.svanekebio.dk/blogs` (`nginx/biofront-blogs-proxy.conf`, GET-only, never drafts). The link's tooltip is `FOROMTALE` from `.env` at build time, with a default in `nuxt.config.ts` (statichost has no `.env`).

### Film "extras" (badges/icons)

`Filmakt.extra` is a free-text, comma-separated tag field (e.g. `"star, 3D"`). `app/composables/useFilmExtras.ts` matches these tags exactly (case-insensitive) against `app/config/filmExtras.json` to resolve icon/description metadata, rendered via `FilmExtraIcons.vue`. Exact tag matching (not substring) is deliberate, so a title containing "3D" doesn't false-positive.

### Structure

```
app/
  app.vue                    # <NuxtLayout><NuxtPage /></NuxtLayout>
  layouts/default.vue        # header + #content slot + footer
  components/
    AppHeader.vue             # logo, burger menu, fullscreen overlay nav
    FilmCard.vue              # film card in the homepage grid
    FilmExtraIcons.vue         # renders extra/badge icons for a Filmakt row
    ForomtaleDialog.vue        # dialog with the cinema's own review of a film
    InfoBanner.vue             # dismissable info banner (persisted to localStorage)
    InstallAppHelp.vue         # how to install the app by hand (iOS / Android / desktop)
    VideoEmbed.vue              # Vimeo/YouTube trailer embed, dblclick-to-fullscreen
  composables/
    useBiofilm.ts             # cached biofilm fetches + Filmakt/Page types (the API contract)
    useDailyRefresh.ts         # 06:30 staleness rule + refetch on visibility/focus
    useForomtale.ts            # the film's review from toolsapi's blogs service
    useFilmGroups.ts           # groups /filmakt rows into one card per film
    useFilmExtras.ts            # resolves Filmakt.extra tags to icon metadata
    useInstallApp.ts            # menu item "Hent Svaneke Bio som app": beforeinstallprompt, else InstallAppHelp
  pages/
    index.vue                 # homepage: film grid (PrimeVue DataView)
    tidligere.vue             # past films, latest first
    arr/[id].vue                # single film/screening page (id = arr_nr)
    pages/[slug].vue              # info page, slug = fname without .html
  plugins/sw.client.ts        # registers /sw.js, update check on resume, reload on new worker
  plugins/install.client.ts   # listens for beforeinstallprompt from app start
  utils/serviceWorker.ts      # checkForAppUpdate()
  assets/css/                 # tailwind.css (entrypoint) + base-styles.css + bio.css (ported v1 theme)
test/setup.ts                # stubs Nuxt auto-imports (ref/computed/useRoute/useBiofilm/NuxtLink/...) for unit tests
```

Tests live in `__tests__/` next to the code they cover, run with Vitest + `@vue/test-utils` (happy-dom). None hit the real biofilm — pages get a stubbed `useBiofilm()` (`test/setup.ts`, per-test mocks), and `useBiofilm.test.ts` stubs `$fetch`; which stands in for Nuxt's auto-import and component-auto-registration machinery (a full Nuxt runtime isn't booted for tests).

### Service worker / installed app (PWA)

`public/sw.js` caches the app shell and JS per build: `nuxt.config.ts` (nitro `close` hook) replaces `__BUILD_ID__` with Nuxt's build id at generate time, so every deploy ships a byte-different `sw.js`. Only then does the browser install a new worker, whose `activate` drops the previous build's cache. The biofilm API cache (`biofront-api-v3`) and the image cache are kept across builds. An installed app is resumed rather than navigated, so `app/plugins/sw.client.ts` also checks for a new `sw.js` on `visibilitychange`, and the pages check when loading data fails (`checkForAppUpdate` in `app/utils/serviceWorker.ts`). When a new worker takes over a page an older one controlled, the page reloads once. Don't hand-bump cache names, and keep the placeholder in `public/sw.js`. `e2e/sw-update.e2e.ts` covers this against a copy of `.output/public`.

### Explicitly not used

- **Vuetify** — dropped in favor of PrimeVue to avoid CSS conflicts and duplicate bundle weight; don't add it back or mix component libraries.
- **Vite config** — no separate Vite setup needed; it's Nuxt's built-in build engine, configured (where needed) under the `vite` key in `nuxt.config.ts`.

## Deploy

Two independent deploy targets from the same static build (`.output/public`), detailed in `deploy.md`:
- `local.svanekebio.dk` — dev/staging on this server: nginx vhost `/etc/nginx/sites-available/local.svanekebio.dk` serves `.output/public` directly (SPA fallback `/200.html`), cert `--cert-name local.svanekebio.dk` (certbot webroot). Behind Cloudflare proxy. It reaches biofilm same-origin via a GET-only nginx proxy `location /biofilm/` → toolsapi's Traefik (127.0.0.1:8081), which avoids the LAN NAT hairpin and can never write; so it's built with `NUXT_PUBLIC_BIOFILM_API_BASE=https://local.svanekebio.dk/biofilm`. Deploy is manual `git pull && npm install && NUXT_PUBLIC_BIOFILM_API_BASE=https://local.svanekebio.dk/biofilm npx nuxi generate` on the server, no reload needed.
- `svanekebio.dk` (+ `www`, redirected to apex) — production on statichost.eu (site `biofront.statichost.page`), builds per `statichost.yml`, triggered by `POST https://builder.statichost.eu/biofront` from the GitHub Action `.github/workflows/statichost.yml` (push to `main` only — no repo webhook, since webhooks can't filter branches and `develop` must not deploy) and a daily 06:15 cron job on the server. Cloudflare is DNS only (grey cloud) for these records; statichost handles certs. Film routes created after the last build get served as `404.html` (the app, but HTTP 404) until the next build.

Every :443 vhost on this server must `include /etc/letsencrypt/options-ssl-nginx.conf` — mismatched `ssl_prefer_server_ciphers` between vhosts breaks Cloudflare's TLS HelloRetryRequest and yields 525 (see `deploy.md`).

`develop` is the active working branch; `main` is the production branch — release by merging `develop` into `main` and pushing.
