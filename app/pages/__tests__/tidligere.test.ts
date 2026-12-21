import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'
import TidligerePage from '../tidligere.vue'

const films = [
  { arr_nr: 1, ainfo_nr: 'A', title: 'Oldest', start: '2020-01-01T19:45:00' },
  { arr_nr: 2, ainfo_nr: 'B', title: 'Middle', start: '2020-02-01T19:45:00' },
  { arr_nr: 3, ainfo_nr: 'C', title: 'Latest', start: '2020-03-01T19:45:00' },
]

describe('tidligere page', () => {
  it('shows at most antalGamleFilm films (2 in test/setup.ts), latest first', async () => {
    ;(globalThis as any).useBiofilm = vi.fn(() => ({ loadAllFilms: vi.fn().mockResolvedValue(films) }))
    const wrapper = mount(TidligerePage)
    await flushPromises()
    expect(wrapper.findAll('h3').map(h => h.text())).toEqual(['Latest', 'Middle'])
  })

  it('shows an error with a retry button when the fetch fails', async () => {
    const loadAllFilms = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(films)
    ;(globalThis as any).useBiofilm = vi.fn(() => ({ loadAllFilms }))
    const wrapper = mount(TidligerePage)
    await flushPromises()
    await wrapper.find('.retry-button').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('h3')).toHaveLength(2)
  })
})
