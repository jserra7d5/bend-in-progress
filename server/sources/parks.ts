import type { LngLat } from '../../shared/types.ts'
import { getText, mapLimit } from '../lib/http.ts'
import { decodeEntities, stripHtml } from '../lib/text.ts'
import { defineSource } from './source.ts'

const INDEX = 'https://www.bendparksandrec.org/about/current-projects/'

export interface ParkRow {
  slug: string; url: string; title: string; address?: string; trail: boolean; point: LngLat
  /** 0 planning, 1 design, 2 permitting, 3 construction */
  phase?: number
  text?: string; funding?: string; finish?: string
}

/** Projects the district lists but doesn't pin, placed from its own project documents. */
const PLACED: Record<string, LngLat> = {
  // The planned trail on the Study Area Map (February 2026), between the river and Cinder Cone Natural Area.
  'deschutes-river-trail-south-study': [-121.36091, 44.00814],
}

/** The parks district has no API, but its project map is drawn from markers in the page. */
export function parseIndex(html: string): ParkRow[] {
  const marker = /<div class="marker([^"]*)" data-lat="([-\d.]+)" data-lng="([-\d.]+)"[^>]*>\s*<h4><a href="(https:\/\/www\.bendparksandrec\.org\/project\/([\w-]+)\/)"[^>]*>([\s\S]*?)<\/a><\/h4>\s*(?:<p class="address">([\s\S]*?)<\/p>)?/g
  const pinned = [...html.matchAll(marker)].map((m): ParkRow => ({
    slug: m[5]!, url: m[4]!, title: stripHtml(m[6]!), trail: /\btrails\b/.test(m[1]!),
    address: m[7] ? stripHtml(m[7]).replace(/,\s*Bend\b.*$/i, '') || undefined : undefined,
    point: [Number(m[3]), Number(m[2])],
  }))
  // A project can be on the page's list without being on its map.
  const known = new Set(pinned.map((p) => p.slug)), unpinned: ParkRow[] = []
  for (const [, url, slug, name] of html.matchAll(/<a href="(https:\/\/www\.bendparksandrec\.org\/project\/([\w-]+)\/)"[^>]*>([^<]+)<\/a>/g)) {
    const title = stripHtml(name!)
    if (known.has(slug!) || !title || /^read more$/i.test(title)) continue
    known.add(slug!)
    const point = PLACED[slug!]
    if (point) unpinned.push({ slug: slug!, url: url!, title, trail: /\btrail\b/i.test(title), address: undefined, point })
    else console.warn(`[parks] ${slug} has no pin on the district's map, so it is left out; add it to PLACED`)
  }
  return [...pinned, ...unpinned]
}

const NEWS = /\b(is|are|be|remain) closed\b|closures?|will not be|delay|reopen|now open|has a new home|will be open/i
const BUILDS = /\b(project|plans?|work|improvements?|amenities|renovations?|phase \w+|features|updates?)\b[^.]{0,60}\b(include|includes|included|including|consists?|involves?|will|constructed|proposed)\b|\b(replac|install|construct|renovat|relocat|resurfac|re-?lin|widen|build)(e|es|ing|ion|ed)?\b|\bwill (provide|add|be a)\b|\bplanned (trail|to be)\b|\bconcept\b[^.]*\bapproved\b|\bpurpose is\b|\bdue for\b|working together to add/i
const ASIDE = /\?$|^(funding|this condition)\b|\b(webpage|visit|view|click|find|contact|call|speak to|sign up|email|detours?|patience|apologi[sz]e|respect|appreciated|documents and plans tab)\b/i

/**
 * The pages open with closures, history or thanks. Pick the district's own sentences about what is
 * being built, in the order it wrote them, then its news. Nothing is reworded.
 */
export function pickText(paragraphs: string[]): string | undefined {
  const sentences = [...new Set(paragraphs.flatMap((p) => p.split(/(?<=[a-z\d)”%]{2}[.!?])\s+(?=[A-Z“])/)))].filter((s) => s.length > 30 && !ASIDE.test(s))
  const take = (list: string[], max: number) => { let left = max; return list.filter((s) => (left -= s.length) >= 0).join(' ') }
  const news = sentences.filter((s) => NEWS.test(s)), builds = sentences.filter((s) => !NEWS.test(s) && BUILDS.test(s))
  const plain = take(builds, 650) || take(sentences.filter((s) => !NEWS.test(s)), 400)
  return [plain, take(news.slice(0, 2), 420)].filter(Boolean).join('\n') || undefined
}

export function parseProject(html: string): Pick<ParkRow, 'phase' | 'text' | 'funding' | 'finish'> {
  // Reached phases accumulate, so the count tells us where the project is.
  const reached = new Set([...html.matchAll(/current-in-(planning|design|permitting|construction)/g)].map((m) => m[1])).size
  const field = (label: string) => {
    const raw = html.match(new RegExp(`<label>${label}\\s*:?\\s*</label>([^<]*)`, 'i'))?.[1]
    return raw ? decodeEntities(raw).trim() || undefined : undefined
  }
  const overview = html.match(/<h3>Project Overview<\/h3>([\s\S]*?)<label>/)?.[1] ?? ''
  const paragraphs = [...overview.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => stripHtml(m[2]!)).filter((p) => p.length > 60)
  return {
    phase: reached ? reached - 1 : undefined,
    text: pickText(paragraphs),
    funding: field('Total Funding Allocated'),
    finish: field('Estimated Completion'),
  }
}

export const parks = defineSource<ParkRow>({
  id: 'parks', label: 'Bend Park & Recreation District projects', url: INDEX, ttlMinutes: 6 * 60,
  async fetch() {
    const rows = parseIndex(await getText(INDEX))
    if (!rows.length) throw new Error('No project markers found; the page layout may have changed')
    return mapLimit(rows, 4, async (row) => ({ ...row, ...parseProject(await getText(row.url)) }))
  },
})
