import { isStale } from '~/composables/useDailyRefresh'

// Data from toolsapi's biofilm service (https://tools.nbinfo.eu/biofilm), read-only (GET).
// Field names match biofilm's FilmaktResponse / PageResponse.

export interface Filmakt {
  arr_nr: number
  ainfo_nr: string | null
  start: string
  title: string | null
  description: string | null
  long_description: string | null
  genre: string | null
  subgenre: string | null
  poster_url: string | null
  rating: string | null
  nautanb: string | null
  nautanmeld: string | null
  playdk: string | null
  extra: string | null
  is_locked: boolean
  created_at: string
  updated_at: string
  tmdb: string | null
}

export interface Page {
  id: number
  title: string
  fname: string
  pagehtml: string | null
  img: string | null
  created_at: string
}

/** A row of /films: every screening, past ones too, without /filmakt's TMDB data and cleanups. */
export type Film = Omit<Filmakt, 'tmdb'>

/** The same cleanups as biofilm's filmakt view (toolsapi: services/biofilm/app/db.py), which has only upcoming screenings. */
export function filmToFilmakt (film: Film): Filmakt {
  const foredrag = 'Via livestream fra Aarhus Universitet'
  return {
    ...film,
    title: film.title?.replace(' (via livestream fra Aarhus Universitet)', '') ?? null,
    description: film.subgenre === 'Foredrag'
      ? (film.description ? `${foredrag}: ${film.description}` : foredrag)
      : film.description,
    poster_url: film.poster_url?.replace('http://', 'https://') ?? null,
    tmdb: null,
  }
}

interface CacheEntry {
  promise: Promise<unknown>
  loadedAt: Date
}

// Shared by all pages for the whole page load: one /filmakt (and one /pages) request, reused when
// navigating between the homepage and film pages. Refetched once it's from before the latest
// daily refresh point (06:30, see useDailyRefresh), and dropped if the request fails.
const cache = new Map<string, CacheEntry>()

// Without a connection to biofilm the site keeps showing what it has: the last data fetched in this
// page load, or the service worker's cached copy (marked with OFFLINE_HEADER, see public/sw.js).
// Such an offline copy is never counted as fresh, so the next load tries biofilm again.
const OFFLINE_HEADER = 'x-biofront-offline'
const lastGood = new Map<string, unknown>()
const offline = new Set<string>()

/** For tests only. */
export function resetBiofilmCache () {
  cache.clear()
  lastGood.clear()
  offline.clear()
}

export function useBiofilm () {
  const { public: { biofilm } } = useRuntimeConfig()
  const apiBase = biofilm.apiBase
  // Reject instead of hanging forever when biofilm is unreachable, so pages can show an error
  const timeout = 10000

  function load<T> (path: string, force = false): Promise<T> {
    const hit = cache.get(path)
    if (hit && !force && !isStale(hit.loadedAt, new Date())) return hit.promise as Promise<T>
    const entry: CacheEntry = { promise: Promise.resolve(), loadedAt: new Date() }
    let fromSwCache = false
    entry.promise = $fetch<T>(`${apiBase}${path}`, {
      timeout,
      onResponse ({ response }) {
        fromSwCache = response.headers.get(OFFLINE_HEADER) === '1'
      },
    }).then(
      (data) => {
        lastGood.set(path, data)
        if (fromSwCache) markOffline(path, entry)
        else offline.delete(path)
        return data
      },
      (err) => {
        if (!lastGood.has(path)) {
          if (cache.get(path) === entry) cache.delete(path)
          throw err
        }
        markOffline(path, entry)
        return lastGood.get(path) as T
      },
    )
    cache.set(path, entry)
    return entry.promise as Promise<T>
  }

  function markOffline (path: string, entry: CacheEntry) {
    offline.add(path)
    entry.loadedAt = new Date(0) // stale: the next load fetches again
  }

    /** Upcoming screenings (one row per screening), sorted by start. */
  function loadFilmakt ({ force = false } = {}) {
    return load<Filmakt[]>('/filmakt', force)
  }

  /** All screenings, past and upcoming, in no particular order. `tmdb` is always null: see loadTmdb(). */
  async function loadAllFilms () {
    return (await load<Film[]>('/films')).map(filmToFilmakt)
  }

  /** A film's TMDB data (JSON text, as in Filmakt.tmdb), for films that are no longer in /filmakt. */
  async function loadTmdb (ainfoNr: string) {
    return (await load<{ kjson: string | null }>(`/tmdb/${ainfoNr}`)).kjson
  }

  /** Info pages, looked up by `fname` (e.g. omBio.html -> /pages/omBio). */
  function loadPages () {
    return load<Page[]>('/pages')
  }

  /** True when the last loadFilmakt() result is an offline copy rather than fresh from biofilm. */
  function filmaktIsOffline () {
    return offline.has('/filmakt')
  }

  return { loadFilmakt, loadAllFilms, loadTmdb, loadPages, filmaktIsOffline }
}
