import { inPolygon, milesBetween } from './geo.ts'
import { CATEGORIES, type Category, type LngLat, type Project } from './types.ts'

export const STAGES = {
  planned: 'Early planning', design: 'Design', review: 'In review', approved: 'Approved',
  building: 'Permit issued or under construction', finished: 'Finished', none: 'No stage listed',
} as const
export type Stage = keyof typeof STAGES

const STAGE_OF_STEP: Record<string, Stage> = {
  Idea: 'planned', Planning: 'planned', Design: 'design', Applied: 'review', 'City review': 'review', 'Permit review': 'review',
  'Building permits': 'review', Permitting: 'review', Approved: 'approved', 'Permit issued': 'building', Construction: 'building', Finished: 'finished', Open: 'finished',
}
/** Every agency names its stages differently; this puts them on one scale. */
export const stageOf = (p: Project): Stage => STAGE_OF_STEP[p.steps?.[p.step ?? -1] ?? ''] ?? 'none'

/** One query over projects. The browser, the export endpoint and shared links all use this. */
export interface Filter {
  q: string
  stages: string[]; kinds: string[]; districts: string[]; agencies: string[]
  minValue?: number; maxValue?: number; minUnits?: number; minSqft?: number
  /** ISO days, inclusive. */
  startFrom?: string; startTo?: string
  finishFrom?: number; finishTo?: number
  /** west,south,east,north */
  bbox?: [number, number, number, number]
  near?: { point: LngLat; miles: number }
}
export const EMPTY: Filter = { q: '', stages: [], kinds: [], districts: [], agencies: [] }

const LISTS = { stage: 'stages', kind: 'kinds', district: 'districts', agency: 'agencies' } as const
export type Facet = (typeof LISTS)[keyof typeof LISTS]
const NUMBERS = ['minValue', 'maxValue', 'minUnits', 'minSqft', 'finishFrom', 'finishTo'] as const
const DAYS = ['startFrom', 'startTo'] as const
const ISO = /^\d{4}-\d{2}-\d{2}$/

export const NO_DISTRICT = 'Outside city districts'
export const facetValue = (p: Project, f: Facet): string =>
  f === 'stages' ? stageOf(p) : f === 'kinds' ? p.kind : f === 'agencies' ? p.agency : p.district ?? NO_DISTRICT

/** "2027-03-01" is one day; "Summer 2027" could be any day that year. */
export function daySpan(s: string | undefined): [string, string] | undefined {
  if (!s) return undefined
  if (ISO.test(s)) return [s, s]
  const years = s.match(/\b20\d{2}\b/g)
  return years ? [`${years[0]}-01-01`, `${years.at(-1)}-12-31`] : undefined
}

function haystack(p: Project): string {
  return [p.title, p.kind, p.address, p.summary, p.district, p.status, ...(p.taxlots ?? []), ...(p.filings ?? []).flatMap((f) => [f.number, f.type])].join(' ').toLowerCase()
}

export function matcher(f: Filter): (p: Project) => boolean {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  const lists = Object.values(LISTS).filter((k) => f[k].length).map((k) => [k, new Set(f[k])] as const)
  // A project that doesn't list a number can't satisfy a rule about that number.
  const between = (n: number | undefined, lo?: number, hi?: number) =>
    (lo === undefined && hi === undefined) || (n !== undefined && n >= (lo ?? -Infinity) && n <= (hi ?? Infinity))
  const overlaps = (s: string | undefined, lo?: string, hi?: string) => {
    if (!lo && !hi) return true
    const span = daySpan(s)
    return span !== undefined && span[1] >= (lo ?? '') && span[0] <= (hi ?? '9999')
  }
  return (p) => {
    for (const [k, set] of lists) if (!set.has(facetValue(p, k))) return false
    if (!between(p.budget, f.minValue, f.maxValue) || !between(p.units, f.minUnits) || !between(p.sqft, f.minSqft)) return false
    if (!overlaps(p.start, f.startFrom, f.startTo)) return false
    if (!overlaps(p.finish, f.finishFrom ? `${f.finishFrom}-01-01` : undefined, f.finishTo ? `${f.finishTo}-12-31` : undefined)) return false
    if (f.bbox && !(p.point[0] >= f.bbox[0] && p.point[0] <= f.bbox[2] && p.point[1] >= f.bbox[1] && p.point[1] <= f.bbox[3])) return false
    if (f.near && milesBetween(f.near.point, p.point) > f.near.miles) return false
    if (!terms.length) return true
    const hay = haystack(p)
    return terms.every((t) => hay.includes(t))
  }
}

/** Counts for one facet with its own choices ignored, so each number says what ticking it would add. */
export function facetCounts(projects: Project[], f: Filter, facet: Facet): Map<string, number> {
  const match = matcher({ ...f, [facet]: [] })
  const out = new Map<string, number>()
  for (const p of projects) if (match(p)) out.set(facetValue(p, facet), (out.get(facetValue(p, facet)) ?? 0) + 1)
  return out
}

export function activeCount(f: Filter): number {
  return Number(f.q.trim() !== '') + Object.values(LISTS).filter((k) => f[k].length).length
    + Number(f.minValue !== undefined || f.maxValue !== undefined) + Number(f.minUnits !== undefined) + Number(f.minSqft !== undefined)
    + Number(Boolean(f.startFrom || f.startTo)) + Number(Boolean(f.finishFrom || f.finishTo))
}

// ---------------------------------------------------------------- query string

export function toParams(f: Filter, categories: Iterable<Category>): URLSearchParams {
  const q = new URLSearchParams({ show: [...categories].join(',') })
  if (f.q.trim()) q.set('q', f.q.trim())
  for (const [name, key] of Object.entries(LISTS)) for (const v of f[key]) q.append(name, v)
  for (const k of [...NUMBERS, ...DAYS]) if (f[k] !== undefined && f[k] !== '') q.set(k, String(f[k]))
  if (f.bbox) q.set('bbox', f.bbox.map((n) => n.toFixed(5)).join(','))
  if (f.near) q.set('near', [...f.near.point, f.near.miles].join(','))
  return q
}

/** Throws RangeError with a readable message when a value makes no sense. */
export function fromParams(q: URLSearchParams): { filter: Filter; categories?: Category[] } {
  const filter: Filter = { ...EMPTY, q: (q.get('q') ?? '').slice(0, 200) }
  for (const [name, key] of Object.entries(LISTS)) filter[key] = q.getAll(name).slice(0, 200)
  for (const s of filter.stages) if (!Object.hasOwn(STAGES, s)) throw new RangeError(`Unknown stage "${s}". Use one of: ${Object.keys(STAGES).join(', ')}.`)
  for (const k of NUMBERS) if (q.get(k)) {
    const n = Number(q.get(k))
    if (!Number.isFinite(n)) throw new RangeError(`${k} must be a number.`)
    filter[k] = n
  }
  for (const k of DAYS) if (q.get(k)) {
    if (!ISO.test(q.get(k)!)) throw new RangeError(`${k} must look like 2026-06-30.`)
    filter[k] = q.get(k)!
  }
  const list = (name: string, size: number): number[] | undefined => {
    if (!q.get(name)) return undefined
    const n = q.get(name)!.split(',').map(Number)
    if (n.length !== size || n.some((x) => !Number.isFinite(x))) throw new RangeError(`${name} needs ${size} numbers separated by commas.`)
    return n
  }
  filter.bbox = list('bbox', 4) as Filter['bbox']
  const near = list('near', 3)
  if (near) filter.near = { point: [near[0]!, near[1]!], miles: near[2]! }
  const show = q.has('show') ? q.get('show')!.split(',').filter(Boolean) : undefined
  for (const c of show ?? []) if (!(CATEGORIES as readonly string[]).includes(c)) throw new RangeError(`Unknown category "${c}". Use any of: ${CATEGORIES.join(', ')}.`)
  return { filter, categories: show as Category[] | undefined }
}

export const districtAt = (point: LngLat, districts: { name: string; shape: Parameters<typeof inPolygon>[1] }[]): string | undefined =>
  districts.find((d) => inPolygon(point, d.shape))?.name
