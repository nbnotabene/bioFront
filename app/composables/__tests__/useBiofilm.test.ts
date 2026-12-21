import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useBiofilm, resetBiofilmCache, filmToFilmakt } from '../useBiofilm'

const rows = [{ arr_nr: 1, title: 'Film One' }]

describe('useBiofilm', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetBiofilmCache()
    fetchMock = vi.fn().mockResolvedValue(rows)
    ;(globalThis as any).$fetch = fetchMock
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('fetches /filmakt from the configured biofilm base with a timeout', async () => {
    await useBiofilm().loadFilmakt()
    expect(fetchMock).toHaveBeenCalledWith('https://tools.nbinfo.eu/biofilm/filmakt', expect.objectContaining({ timeout: 10000 }))
  })

  it('shares one request between callers, including concurrent ones', async () => {
    const [a, b] = await Promise.all([useBiofilm().loadFilmakt(), useBiofilm().loadFilmakt()])
    await useBiofilm().loadFilmakt()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(a).toBe(b)
  })

  it('refetches with force', async () => {
    await useBiofilm().loadFilmakt()
    await useBiofilm().loadFilmakt({ force: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refetches once the cached data is from before the latest 06:30', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 9, 23, 0))
    await useBiofilm().loadFilmakt()
    vi.setSystemTime(new Date(2026, 0, 10, 6, 0))
    await useBiofilm().loadFilmakt()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.setSystemTime(new Date(2026, 0, 10, 6, 31))
    await useBiofilm().loadFilmakt()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not cache a failed request', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'))
    await expect(useBiofilm().loadFilmakt()).rejects.toThrow('timeout')
    await expect(useBiofilm().loadFilmakt()).resolves.toBe(rows)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caches /pages separately from /filmakt', async () => {
    await useBiofilm().loadPages()
    await useBiofilm().loadPages()
    await useBiofilm().loadFilmakt()
    expect(fetchMock.mock.calls.map(c => c[0])).toEqual([
      'https://tools.nbinfo.eu/biofilm/pages',
      'https://tools.nbinfo.eu/biofilm/filmakt',
    ])
  })

  it('keeps the last data when biofilm cannot be reached, marks it offline and tries again next time', async () => {
    const biofilm = useBiofilm()
    await biofilm.loadFilmakt()
    expect(biofilm.filmaktIsOffline()).toBe(false)

    fetchMock.mockRejectedValueOnce(new Error('502 Bad Gateway'))
    await expect(biofilm.loadFilmakt({ force: true })).resolves.toBe(rows)
    expect(biofilm.filmaktIsOffline()).toBe(true)

    const newRows = [{ arr_nr: 2, title: 'Film Two' }]
    fetchMock.mockResolvedValueOnce(newRows)
    await expect(biofilm.loadFilmakt()).resolves.toBe(newRows) // not served from the cache
    expect(biofilm.filmaktIsOffline()).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it("marks the service worker's cached copy as offline", async () => {
    fetchMock.mockImplementationOnce(async (_url: string, opts: any) => {
      opts.onResponse({ response: new Response('[]', { headers: { 'X-Biofront-Offline': '1' } }) })
      return rows
    })
    const biofilm = useBiofilm()
    await expect(biofilm.loadFilmakt()).resolves.toBe(rows)
    expect(biofilm.filmaktIsOffline()).toBe(true)
    await biofilm.loadFilmakt()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('filmToFilmakt', () => {
  it("applies the filmakt view's cleanups to a /films row", () => {
    const film = {
      title: 'Kaffe (via livestream fra Aarhus Universitet)',
      subgenre: 'Foredrag',
      description: 'Om kaffe',
      poster_url: 'http://www.kultunaut.dk/a.jpg',
    } as any
    expect(filmToFilmakt(film)).toMatchObject({
      title: 'Kaffe',
      description: 'Via livestream fra Aarhus Universitet: Om kaffe',
      poster_url: 'https://www.kultunaut.dk/a.jpg',
      tmdb: null,
    })
  })
})
