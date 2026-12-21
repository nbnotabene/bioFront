import { describe, it, expect } from 'vitest'
import { groupFilmakt, pastFilmGroups } from '../useFilmGroups'
import type { Filmakt } from '../useBiofilm'

function film (overrides: Partial<Filmakt>): Filmakt {
  return {
    arr_nr: 1,
    ainfo_nr: null,
    start: '2026-01-01T18:00:00+01:00',
    title: 'Film',
    description: null,
    long_description: null,
    genre: null,
    subgenre: null,
    poster_url: null,
    rating: null,
    nautanb: null,
    nautanmeld: null,
    playdk: null,
    extra: null,
    is_locked: false,
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
    tmdb: null,
    ...overrides,
  }
}

describe('groupFilmakt', () => {
  it('groups multiple showings of the same film by ainfo_nr into one group', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: 'A1', title: 'Same Film', start: '2026-01-02T18:00:00+01:00' }),
      film({ arr_nr: 2, ainfo_nr: 'A1', title: 'Same Film', start: '2026-01-01T18:00:00+01:00' }),
    ]
    const groups = groupFilmakt(films)
    expect(groups).toHaveLength(1)
    expect(groups[0].showtimes).toHaveLength(2)
  })

  it('sorts showtimes within a group earliest first, and uses the earliest arr_nr for the link', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: 'A1', start: '2026-01-05T18:00:00+01:00' }),
      film({ arr_nr: 2, ainfo_nr: 'A1', start: '2026-01-01T18:00:00+01:00' }),
    ]
    const [group] = groupFilmakt(films)
    expect(group.showtimes.map(s => s.arr_nr)).toEqual([2, 1])
    expect(group.arr_nr).toBe(2)
  })

  it('treats rows with ainfo_nr === null and different titles as standalone, one group each', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: null, title: 'Standalone One' }),
      film({ arr_nr: 2, ainfo_nr: null, title: 'Standalone Two' }),
    ]
    const groups = groupFilmakt(films)
    expect(groups).toHaveLength(2)
    expect(groups.every(g => g.showtimes.length === 1)).toBe(true)
  })

  it('falls back to grouping by normalized title when ainfo_nr is null (missing from Kultunaut source)', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: null, title: 'Dobbeltspil', start: '2026-09-10T19:45:00+01:00' }),
      film({ arr_nr: 2, ainfo_nr: null, title: ' dobbeltspil ', start: '2026-09-12T19:45:00+01:00' }),
      film({ arr_nr: 3, ainfo_nr: null, title: 'DOBBELTSPIL', start: '2026-09-13T16:00:00+01:00' }),
    ]
    const groups = groupFilmakt(films)
    expect(groups).toHaveLength(1)
    expect(groups[0].showtimes).toHaveLength(3)
  })

  it('never mixes a title-fallback group with rows that have an ainfo_nr', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: null, title: 'Same Title' }),
      film({ arr_nr: 2, ainfo_nr: 'A1', title: 'Same Title' }),
    ]
    const groups = groupFilmakt(films)
    expect(groups).toHaveLength(2)
  })

  it('keeps untitled null-ainfo_nr rows standalone instead of merging them', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: null, title: null }),
      film({ arr_nr: 2, ainfo_nr: null, title: null }),
    ]
    const groups = groupFilmakt(films)
    expect(groups).toHaveLength(2)
  })

  it('orders groups by their earliest showtime', () => {
    const films = [
      film({ arr_nr: 1, ainfo_nr: 'A1', title: 'Later', start: '2026-02-01T18:00:00+01:00' }),
      film({ arr_nr: 2, ainfo_nr: 'A2', title: 'Earlier', start: '2026-01-01T18:00:00+01:00' }),
    ]
    const groups = groupFilmakt(films)
    expect(groups.map(g => g.title)).toEqual(['Earlier', 'Later'])
  })
})

describe('pastFilmGroups', () => {
  const row = (arr_nr: number, ainfo_nr: string, start: string) => ({ arr_nr, ainfo_nr, title: ainfo_nr, start }) as any
  const now = new Date('2026-12-21T12:00:00')
  const films = [
    row(1, 'long-run', '2026-11-01T16:00:00'),
    row(2, 'short-run', '2026-11-20T16:00:00'),
    row(3, 'long-run', '2026-12-10T16:00:00'),
    row(4, 'still-showing', '2026-12-20T16:00:00'),
    row(5, 'still-showing', '2026-12-27T16:00:00'),
  ]

  it('sorts by last screening, latest first, without films that have screenings to come', () => {
    expect(pastFilmGroups(films, 8, now).map(g => g.ainfo_nr)).toEqual(['long-run', 'short-run'])
  })

  it('returns at most max films', () => {
    expect(pastFilmGroups(films, 1, now)).toHaveLength(1)
  })
})
