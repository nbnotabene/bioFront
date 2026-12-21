import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import ArrPage from '../[id].vue'
import type { Filmakt } from '~/composables/useBiofilm'

const mockFilm = {
  arr_nr: 999,
  ainfo_nr: null,
  title: 'Test Movie',
  subgenre: 'Drama',
  rating: 'A',
  description: 'A great movie',
  long_description: null,
  start: '2026-01-01T18:00:00+01:00',
  poster_url: null,
  tmdb: null,
} as Filmakt

/** Stub useBiofilm so loadFilmakt resolves to `list`; the page shows the row matching the route's id (default: the first). */
function mockFilmakt (list: Partial<Filmakt>[], id = list[0]?.arr_nr) {
  ;(globalThis as any).useRoute = vi.fn(() => ({ params: { id: String(id) } }))
  ;(globalThis as any).useBiofilm = vi.fn(() => ({ loadFilmakt: vi.fn().mockResolvedValue(list) }))
}

describe('arr/[id] page', () => {
  beforeEach(() => {
    ;(globalThis as any).useRoute = vi.fn(() => ({ params: { id: '999' } }))
  })

  it('shows loading state initially', () => {
    ;(globalThis as any).useBiofilm = vi.fn(() => ({
      loadFilmakt: vi.fn(() => new Promise(() => {})),
    }))
    const wrapper = mount(ArrPage)
    expect(wrapper.find('.arr-loading').exists()).toBe(true)
  })

  it('renders film data after fetch', async () => {
    mockFilmakt([mockFilm])
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.text()).toContain('Test Movie')
    expect(wrapper.text()).toContain('Drama')
    expect(wrapper.text()).toContain('A great movie')
  })

  it('shows a single date when ainfo_nr and title are both empty (standalone event)', async () => {
    mockFilmakt([{ ...mockFilm, title: null }, { ...mockFilm, arr_nr: 1000, title: null }])
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.findAll('.arr-date')).toHaveLength(1)
  })

  it('shows every showtime sharing a normalized title when ainfo_nr is null (Kultunaut omitted it)', async () => {
    const allFilmakt = [
      { ...mockFilm, arr_nr: 20259236, title: 'Dobbeltspil', start: '2026-09-10T19:45:00+01:00' },
      { ...mockFilm, arr_nr: 20259237, title: 'Dobbeltspil', start: '2026-09-12T19:45:00+01:00' },
      { ...mockFilm, arr_nr: 20259238, title: 'Dobbeltspil', start: '2026-09-13T16:00:00+01:00' },
      { ...mockFilm, arr_nr: 1, title: 'Some Other Film', start: '2026-09-11T19:45:00+01:00' },
    ]
    mockFilmakt(allFilmakt)
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.findAll('.arr-date')).toHaveLength(3)
  })

  it('shows every showtime sharing ainfo_nr when the film has multiple screenings', async () => {
    const grouped = { ...mockFilm, arr_nr: 5, ainfo_nr: 'A1' }
    const allFilmakt = [
      { ...grouped, arr_nr: 5, start: '2026-01-05T18:00:00+01:00' },
      { ...grouped, arr_nr: 6, start: '2026-01-06T18:00:00+01:00' },
      { arr_nr: 7, ainfo_nr: 'OTHER', start: '2026-01-07T18:00:00+01:00' },
    ]
    mockFilmakt(allFilmakt)
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.findAll('.arr-date')).toHaveLength(2)
  })

  it('shows a past film from /films, with all its showtimes and its TMDB data', async () => {
    const past = { ...mockFilm, arr_nr: 5, ainfo_nr: 'A1', description: '' }
    const loadTmdb = vi.fn().mockResolvedValue(JSON.stringify({ overview: 'TMDB overview', casted: [{ name: 'An Actor' }] }))
    ;(globalThis as any).useRoute = vi.fn(() => ({ params: { id: '5' } }))
    ;(globalThis as any).useBiofilm = vi.fn(() => ({
      loadFilmakt: vi.fn().mockResolvedValue([mockFilm]),
      loadAllFilms: vi.fn().mockResolvedValue([past, { ...past, arr_nr: 6 }, mockFilm]),
      loadTmdb,
    }))
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.findAll('.arr-date')).toHaveLength(2)
    expect(loadTmdb).toHaveBeenCalledWith('A1')
    expect(wrapper.text()).toContain('TMDB overview')
    expect(wrapper.text()).toContain('An Actor')
  })

  it('shows not-found message when fetch fails', async () => {
    ;(globalThis as any).useBiofilm = vi.fn(() => ({
      loadFilmakt: vi.fn().mockRejectedValue(new Error('timeout')),
    }))
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.find('.arr-notfound').exists()).toBe(true)
  })

  it('shows not-found message when the arr_nr is not among the upcoming screenings', async () => {
    mockFilmakt([mockFilm], 12345)
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.find('.arr-notfound').exists()).toBe(true)
  })

  it('renders VideoEmbed when tmdb videoid is present', async () => {
    mockFilmakt([{ ...mockFilm, tmdb: JSON.stringify({ videoid: '12345678' }) }])
    const wrapper = mount(ArrPage)
    await flushPromises()
    const iframe = wrapper.find('iframe')
    expect(iframe.exists()).toBe(true)
    expect(iframe.attributes('src')).toContain('vimeo.com')
  })

  it('renders director and up to 7 cast members from tmdb credits', async () => {
    const tmdb = JSON.stringify({
      crew: [{ id: 50, name: 'Jane Director', job: 'Director' }, { id: 51, name: 'Some Writer', job: 'Writer' }],
      casted: [
        { id: 1, name: 'Actor One', character: 'Hero', order: 0, profile_path: '/one.jpg' },
        { id: 2, name: 'Actor Two', character: 'Villain', order: 1, profile_path: null },
        { name: 'Actor Three', character: 'Sidekick', order: 2 },
        { id: 4, name: 'Actor Four', character: 'Friend', order: 3 },
        { id: 5, name: 'Actor Five', character: 'Extra', order: 4 },
        { id: 6, name: 'Actor Six', character: 'Neighbour', order: 5 },
        { id: 7, name: 'Actor Seven', character: 'Cop', order: 6 },
        { id: 8, name: 'Actor Eight', character: 'Passerby', order: 7 },
      ],
    })
    mockFilmakt([{ ...mockFilm, tmdb }])
    const wrapper = mount(ArrPage)
    await flushPromises()
    expect(wrapper.text()).toContain('Jane Director')
    expect(wrapper.text()).toContain('Instruktør')
    expect(wrapper.text()).not.toContain('Some Writer')
    expect(wrapper.text()).toContain('Actor One')
    expect(wrapper.text()).toContain('Hero')
    expect(wrapper.text()).toContain('Actor Seven')
    expect(wrapper.text()).not.toContain('Actor Eight')
    const photos = wrapper.findAll('img.arr-credit-photo')
    expect(photos[0]!.attributes('src')).toBe('https://image.tmdb.org/t/p/w185/one.jpg')

    const links = wrapper.findAll('a.arr-credit')
    const directorLink = links.find(l => l.text().includes('Jane Director'))
    expect(directorLink?.attributes('href')).toBe('https://www.themoviedb.org/person/50')
    expect(directorLink?.attributes('target')).toBe('_blank')
    expect(directorLink?.attributes('rel')).toBe('noopener')

    const actorOneLink = links.find(l => l.text().includes('Actor One'))
    expect(actorOneLink?.attributes('href')).toBe('https://www.themoviedb.org/person/1')

    // Actor Three has no id, so it should render as a plain div, not a link
    const divs = wrapper.findAll('div.arr-credit')
    expect(divs.some(d => d.text().includes('Actor Three'))).toBe(true)
    expect(links.some(l => l.text().includes('Actor Three'))).toBe(false)
  })

  it('shows TheMovieDB and Google links in order, TheMovieDB only when tmdb id is known', async () => {
    mockFilmakt([{ ...mockFilm, tmdb: JSON.stringify({ id: 777 }) }])
    const wrapper = mount(ArrPage)
    await flushPromises()
    const linkTags = wrapper.findAll('.arr-links .arr-link-tag')
    expect(linkTags).toHaveLength(2)
    expect(linkTags[0]!.text()).toBe('TheMovieDB')
    expect(linkTags[0]!.attributes('href')).toBe('https://www.themoviedb.org/movie/777')
    expect(linkTags[1]!.text()).toBe('Google')
  })

  it('omits TheMovieDB link when there is no tmdb data', async () => {
    mockFilmakt([mockFilm])
    const wrapper = mount(ArrPage)
    await flushPromises()
    const linkTags = wrapper.findAll('.arr-links .arr-link-tag')
    expect(linkTags).toHaveLength(1)
    expect(linkTags[0]!.text()).toBe('Google')
  })

  it('includes arr_nr class and 3D icon on arr-date when extra contains 3D', async () => {
    const film3D = { ...mockFilm, arr_nr: 20164330, extra: '3D' }
    mockFilmakt([film3D])
    const wrapper = mount(ArrPage)
    await flushPromises()
    const arrDate = wrapper.find('.arr-date')
    expect(arrDate.classes()).toContain('arr-20164330')
    const icon = arrDate.find('.icon-extra')
    expect(icon.exists()).toBe(true)
    expect(icon.attributes('src')).toBe('/img/3d.svg')
  })

  it('marks the currently loaded showtime as active among its siblings', async () => {
    const grouped = { ...mockFilm, arr_nr: 5, ainfo_nr: 'A1' }
    const allFilmakt = [
      { ...grouped, arr_nr: 5, start: '2026-01-05T18:00:00+01:00' },
      { ...grouped, arr_nr: 6, start: '2026-01-06T18:00:00+01:00' },
    ]
    mockFilmakt(allFilmakt)
    const wrapper = mount(ArrPage)
    await flushPromises()
    const arrDates = wrapper.findAll('.arr-date')
    expect(arrDates[0]!.classes()).toContain('is-active')
    expect(arrDates[1]!.classes()).not.toContain('is-active')
    expect(arrDates[0]!.element.tagName).toBe('SPAN')
    expect(arrDates[1]!.attributes('href')).toBe('/arr/6')
  })

  describe('foromtale', () => {
    function mockForomtale (load: () => Promise<string | null>) {
      ;(globalThis as any).useForomtale = vi.fn(() => ({ loadForomtale: vi.fn(load) }))
    }

    it('links to the review, which opens in a dialog and closes again', async () => {
      mockForomtale(async () => '<p>Min tekst</p>')
      mockFilmakt([mockFilm])
      const wrapper = mount(ArrPage)
      await flushPromises()
      const link = wrapper.get('.arr-foromtale button')
      expect(link.text()).toBe('Læs foromtalen')
      expect(link.attributes('title')).toBe('Læs foromtalen af Test')
      expect(wrapper.find('[role=dialog]').exists()).toBe(false)
      await link.trigger('click')
      expect(wrapper.get('[role=dialog]').text()).toContain('Min tekst')
      await wrapper.get('.foromtale-close').trigger('click')
      expect(wrapper.find('[role=dialog]').exists()).toBe(false)
    })

    it('shows the film without a link when there is no review, or it cannot be loaded', async () => {
      for (const load of [async () => null, async () => { throw new Error('down') }]) {
        mockForomtale(load)
        mockFilmakt([mockFilm])
        const wrapper = mount(ArrPage)
        await flushPromises()
        expect(wrapper.text()).toContain('Test Movie')
        expect(wrapper.find('.arr-foromtale').exists()).toBe(false)
      }
    })
  })
})
