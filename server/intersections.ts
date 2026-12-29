import { milesBetween, vertices } from '../shared/geo.ts'
import type { LngLat, SearchHit } from '../shared/types.ts'
import { addressTokens } from './search.ts'
import type { StreetRow } from './sources/city.ts'

interface Corner { a: string; b: string; point: LngLat }

/** People write "Wall and Greenwood", "Wall & Greenwood", "Wall / Greenwood" or "Wall at Greenwood". */
const BETWEEN = /\s*[&/@+]\s*|\s+(?:and|at)\s+/i
export const isIntersection = (q: string): boolean => BETWEEN.test(q)

/** Where two streets meet, read from the city's street lines, which share a point at every crossing. */
export class Corners {
  private readonly corners: Corner[] = []
  constructor(streets: Pick<StreetRow, 'name' | 'shape'>[]) {
    const at = new Map<string, { point: LngLat; names: Set<string> }>()
    for (const s of streets) {
      if (/ramp\b/i.test(s.name)) continue
      for (const p of vertices(s.shape)) {
        const key = p.join()
        const spot = at.get(key) ?? { point: p, names: new Set<string>() }
        at.set(key, spot)
        spot.names.add(s.name)
      }
    }
    const byPair = new Map<string, Corner[]>()
    for (const { point, names } of at.values()) {
      const all = [...names].sort()
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        const known = byPair.get(`${a}|${b}`) ?? []
        // A divided road crosses twice, a few steps apart; a loop road can meet the same street far away.
        if (known.some((c) => milesBetween(c.point, point) < 0.05)) return
        known.push({ a, b, point })
        byPair.set(`${a}|${b}`, known)
      }))
    }
    for (const list of byPair.values()) this.corners.push(...list)
  }

  search(q: string, limit: number): SearchHit[] {
    const parts = q.split(BETWEEN).map(addressTokens)
    if (parts.length !== 2 || !parts[0]!.length) return []
    const [first, second] = parts as [string[], string[]]
    const matches = (name: string, terms: string[]) => { const key = ` ${name.toUpperCase()}`; return terms.every((t) => key.includes(` ${t}`)) }
    const whole = (name: string, terms: string[]) => terms.filter((t) => ` ${name.toUpperCase()} `.includes(` ${t} `)).length
    const hits = this.corners.flatMap(({ a, b, point }) =>
      matches(a, first) && matches(b, second) ? [{ on: a, cross: b, point }] : matches(b, first) && matches(a, second) ? [{ on: b, cross: a, point }] : [])
    const same = (h: { on: string; cross: string }) => hits.filter((x) => x.on === h.on && x.cross === h.cross)
    return hits.map((h) => ({ h, score: whole(h.on, first) + whole(h.cross, second) })).sort((x, y) => y.score - x.score || x.h.cross.localeCompare(y.h.cross)).slice(0, limit)
      .map(({ h }): SearchHit => ({ type: 'intersection', label: `${h.on} & ${h.cross}`, detail: same(h).length > 1 ? `Street intersection, ${same(h).indexOf(h) + 1} of ${same(h).length}` : 'Street intersection', point: h.point }))
  }
}
