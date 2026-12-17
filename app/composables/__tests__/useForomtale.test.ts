import { describe, it, expect, beforeEach, vi } from 'vitest'
import { extractForomtale, resetForomtaleCache, useForomtale } from '../useForomtale'

const doc = (text: string) => `<!-- omtale -->\n\nDB-tekst\n\n<!-- /omtale -->\n\n<!-- foromtale -->\n\n${text}\n\n<!-- /foromtale -->\n\n{%youtube x %}`

describe('extractForomtale', () => {
  it('returns only the text between the foromtale markers', () => {
    expect(extractForomtale(doc('Min tekst'))).toBe('Min tekst')
  })

  it('is null for an empty block, only a comment, or no markers', () => {
    expect(extractForomtale(doc(''))).toBeNull()
    expect(extractForomtale(doc('<!-- skriv her -->'))).toBeNull()
    expect(extractForomtale('DB-tekst')).toBeNull()
  })
})

describe('loadForomtale', () => {
  let items: { id: string, status: string, source: string | null }[]
  let content: string
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetForomtaleCache()
    items = [{ id: 'other', status: 'published', source: null }, { id: 'abc', status: 'published', source: 'biofilm:7' }]
    content = doc('Min **tekst**')
    fetchMock = vi.fn(async (url: string) => url.includes('/docs?') ? { items } : { content })
    ;(globalThis as any).$fetch = fetchMock
  })

  it("finds the film's doc by ainfo_nr and renders the review as HTML", async () => {
    expect((await useForomtale().loadForomtale('7'))?.trim()).toBe('<p>Min <strong>tekst</strong></p>')
    expect(fetchMock.mock.calls[1]![0]).toBe('https://tools.nbinfo.eu/blogs/docs/abc')
  })

  it('is null without a doc, a published doc, a text or an ainfo_nr', async () => {
    const { loadForomtale } = useForomtale()
    expect(await loadForomtale(null)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await loadForomtale('8')).toBeNull()
    content = doc('')
    expect(await loadForomtale('7')).toBeNull()
    items[1]!.status = 'draft'
    expect(await loadForomtale('7')).toBeNull()
  })

  it('shares the list between films, and fetches it again after a failure', async () => {
    const { loadForomtale } = useForomtale()
    fetchMock.mockRejectedValueOnce(new Error('down'))
    await expect(loadForomtale('8')).rejects.toThrow('down')
    await loadForomtale('8')
    await loadForomtale('9')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
