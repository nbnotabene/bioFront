import { isStale } from '~/composables/useDailyRefresh'

// The cinema's own review of a film ("foromtale"): a published doc in toolsapi's blogs service, blog "biofilm".
// The doc belongs to a film through `source: biofilm:<ainfo_nr>` (set by the blog's film template), and the
// review is the text between <!-- foromtale --> and <!-- /foromtale --> (empty until somebody writes it).

const BLOG = 'biofilm'

interface DocListItem {
  id: string
  status: string
  source: string | null
}

let list: { promise: Promise<{ items: DocListItem[] }>, loadedAt: Date } | null = null

/** For tests only. */
export function resetForomtaleCache () {
  list = null
}

/** The markdown between the foromtale markers; null when they are missing or there is no text between them. */
export function extractForomtale (content: string): string | null {
  const text = content.match(/<!--\s*foromtale\s*-->([\s\S]*?)<!--\s*\/foromtale\s*-->/)?.[1] ?? ''
  return text.replace(/<!--[\s\S]*?-->/g, '').trim() || null
}

export function useForomtale () {
  const config = useRuntimeConfig()
  const base = config.public.blogs.apiBase
  const opts = { timeout: 10000 }

  function loadList () {
    if (list && !isStale(list.loadedAt, new Date())) return list.promise
    // Latest showings first, so the current films are always among the 100
    const query = `blog=${BLOG}&status=published&sort_by=start&sort_order=desc&page_size=100`
    const entry = { promise: $fetch<{ items: DocListItem[] }>(`${base}/docs?${query}`, opts), loadedAt: new Date() }
    list = entry
    entry.promise.catch(() => {
      if (list === entry) list = null
    })
    return entry.promise
  }

  /** The film's review as HTML, or null when there is none (no doc, not published, or no text yet). */
  async function loadForomtale (ainfoNr: string | null): Promise<string | null> {
    if (!ainfoNr) return null
    const { items } = await loadList()
    const item = items.find(d => d.source === `${BLOG}:${ainfoNr}` && d.status === 'published')
    if (!item) return null
    const doc = await $fetch<{ content: string }>(`${base}/docs/${item.id}`, opts)
    const text = extractForomtale(doc.content)
    if (!text) return null
    const { marked } = await import('marked') // only fetched when there is a review to show
    return marked.parse(text, { async: false })
  }

  return { loadForomtale }
}
