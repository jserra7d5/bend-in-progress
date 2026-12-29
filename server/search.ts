import type { Project, SearchHit } from '../shared/types.ts'
import { cleanAddress } from './lib/text.ts'
import { type Corners, isIntersection } from './intersections.ts'
import type { AddressRow } from './sources/city.ts'

const ABBREVIATIONS: Record<string, string> = {
  NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W',
  STREET: 'ST', AVENUE: 'AVE', ROAD: 'RD', DRIVE: 'DR', COURT: 'CT', LANE: 'LN', PLACE: 'PL', BOULEVARD: 'BLVD', CIRCLE: 'CIR',
  TERRACE: 'TER', HIGHWAY: 'HWY', PARKWAY: 'PKWY', TRAIL: 'TRL',
  FIRST: '1ST', SECOND: '2ND', THIRD: '3RD', FOURTH: '4TH', FIFTH: '5TH', SIXTH: '6TH', SEVENTH: '7TH', EIGHTH: '8TH', NINTH: '9TH', TENTH: '10TH',
}

/** "123 Northeast Third Street, Bend, OR 97701" -> ["123", "NE", "3RD", "ST"] */
export function addressTokens(q: string): string[] {
  return q.toUpperCase().replace(/,?\s*\bBEND\b(\s*,?\s*(OR|OREGON))?(\s+\d{5}(-\d{4})?)?\s*$/, '')
    .replace(/[.,#]/g, ' ').split(/\s+/).filter(Boolean).map((t) => ABBREVIATIONS[t] ?? t)
}

/** Assessor lot numbers look like 171233CD02600; people type them with spaces, dashes or dots. */
export function asTaxlot(q: string): string | undefined {
  const s = q.toUpperCase().replace(/[\s.-]/g, '')
  return /^\d{6}[0-9A-D]{0,7}$/.test(s) ? s : undefined
}

export class SearchIndex {
  private readonly keys: string[]
  private readonly rows: AddressRow[]
  constructor(rows: AddressRow[]) {
    this.rows = rows
    this.keys = rows.map((r) => ` ${r[0].toUpperCase()}`)
  }

  addresses(q: string, limit: number): SearchHit[] {
    const terms = addressTokens(q).map((t) => ` ${t}`)
    if (!terms.length || terms.join('').length < 3) return []
    const best: { score: number; i: number }[] = []
    for (let i = 0; i < this.keys.length; i++) {
      const key = this.keys[i]!
      if (!terms.every((t) => key.includes(t))) continue
      // Prefer rows that start with the query and match whole words; shorter wins ties.
      const whole = terms.filter((t) => `${key} `.includes(`${t} `)).length
      best.push({ score: (key.startsWith(terms[0]!) ? 0 : 1000) - whole * 100 + key.length, i })
    }
    return best.sort((a, b) => a.score - b.score || a.i - b.i).slice(0, limit).map(({ i }) => this.hit(i, 'address'))
  }

  taxlots(prefix: string, limit: number): SearchHit[] {
    const seen = new Set<string>()
    const hits: SearchHit[] = []
    for (let i = 0; i < this.rows.length && hits.length < limit; i++) {
      const lot = this.rows[i]![1]
      if (!lot.startsWith(prefix) || seen.has(lot)) continue
      seen.add(lot)
      hits.push(this.hit(i, 'taxlot'))
    }
    return hits
  }

  private hit(i: number, type: 'address' | 'taxlot'): SearchHit {
    const [address, taxlot, lng, lat] = this.rows[i]!
    const nice = cleanAddress(address) ?? address
    return type === 'address'
      ? { type, label: nice, detail: taxlot ? `Tax lot ${taxlot}` : undefined, point: [lng, lat], taxlot: taxlot || undefined }
      : { type, label: `Tax lot ${taxlot}`, detail: nice, point: [lng, lat], taxlot }
  }
}

export function searchProjects(projects: Project[], q: string, limit: number): SearchHit[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (q.trim().length < 3) return []
  const hits: { p: Project; score: number }[] = []
  for (const p of projects) {
    if (p.category === 'cameras') continue
    const title = p.title.toLowerCase()
    const hay = `${title} ${p.kind.toLowerCase()} ${p.address?.toLowerCase() ?? ''} ${p.filings?.map((f) => f.number.toLowerCase()).join(' ') ?? ''}`
    if (!terms.every((t) => hay.includes(t))) continue
    hits.push({ p, score: (terms.every((t) => title.includes(t)) ? 0 : 2) + (p.category === 'permits' ? 1 : 0) })
  }
  return hits.sort((a, b) => a.score - b.score || (b.p.budget ?? 0) - (a.p.budget ?? 0)).slice(0, limit)
    .map(({ p }) => ({ type: 'project', label: p.title, detail: p.kind, point: p.point, projectId: p.id }))
}

export function search(q: string, index: SearchIndex, projects: Project[], corners: Corners): SearchHit[] {
  if (isIntersection(q)) return [...corners.search(q, 7), ...searchProjects(projects, q, 3)]
  const lot = asTaxlot(q)
  return [
    ...(lot ? index.taxlots(lot, 6) : []),
    ...(/\d/.test(q) ? index.addresses(q, 6) : []),
    ...searchProjects(projects, q, 5),
    ...(/\d/.test(q) ? [] : index.addresses(q, 4)),
  ].slice(0, 10)
}
