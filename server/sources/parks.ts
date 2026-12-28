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

/** The parks district has no API, but its project map is drawn from markers in the page. */
export function parseIndex(html: string): ParkRow[] {
  const marker = /<div class="marker([^"]*)" data-lat="([-\d.]+)" data-lng="([-\d.]+)"[^>]*>\s*<h4><a href="(https:\/\/www\.bendparksandrec\.org\/project\/([\w-]+)\/)"[^>]*>([\s\S]*?)<\/a><\/h4>\s*(?:<p class="address">([\s\S]*?)<\/p>)?/g
  return [...html.matchAll(marker)].map((m) => ({
    slug: m[5]!, url: m[4]!, title: stripHtml(m[6]!), trail: /\btrails\b/.test(m[1]!),
    address: m[7] ? stripHtml(m[7]).replace(/,\s*Bend\b.*$/i, '') || undefined : undefined,
    point: [Number(m[3]), Number(m[2])],
  }))
}

export function parseProject(html: string): Pick<ParkRow, 'phase' | 'text' | 'funding' | 'finish'> {
  // Reached phases accumulate, so the count tells us where the project is.
  const reached = new Set([...html.matchAll(/current-in-(planning|design|permitting|construction)/g)].map((m) => m[1])).size
  const field = (label: string) => {
    const raw = html.match(new RegExp(`<label>${label}\\s*:?\\s*</label>([^<]*)`, 'i'))?.[1]
    return raw ? decodeEntities(raw).trim() || undefined : undefined
  }
  const overview = html.match(/<h3>Project Overview<\/h3>([\s\S]*?)<label>/)?.[1] ?? ''
  const paragraphs = [...overview.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => stripHtml(m[1]!)).filter((p) => p.length > 60)
  return {
    phase: reached ? reached - 1 : undefined,
    text: paragraphs.slice(0, 2).join(' ') || undefined,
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
