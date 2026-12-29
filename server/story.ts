import { bounds, inPolygon, vertices } from '../shared/geo.ts'
import { lotSize } from '../shared/layers.ts'
import type { Activity, LngLat } from '../shared/types.ts'
import { plainKind, purpose } from './glossary.ts'
import { cleanPermitText, clip, unshout } from './lib/text.ts'
import type { ApprovalRow, LotRow, PermitRow, PlanningRow, ZoneRow } from './sources/city.ts'

/**
 * What a private or public building project is, and what happened to it lately, in sentences made
 * only from the city's own fields. Nothing here guesses: a missing field is a missing phrase.
 */

type Application = Pick<PlanningRow, 'number' | 'type' | 'title' | 'status' | 'filed' | 'decided'>

const MONTHS = 24
const isChange = (type: string): boolean => /modification of approval/i.test(type)
const FILE_NUMBER = /\bPL[A-Z]{2,}\d{6,}\b/g
const sentence = (s: string): string => (/[.!?…]$/.test(s) ? s : `${s}.`)
const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)
const month = (d: string): string => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const list = (items: string[]): string => (items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)
const squareFeet = (p: PermitRow): number | undefined => ((p.sqft ?? 0) >= 100 ? Math.round(p.sqft!) : undefined)

/** An application's own words, when they say more than its type or another file's number. */
function words(a: Application): string | undefined {
  const t = a.title?.replace(/\s+/g, ' ').replace(/^modification of approval( of| to)?\s*[-–:]?\s*/i, '').replace(FILE_NUMBER, '').replace(/\(\s*\)/g, '').replace(/^[\s–-]+|[\s–-]+$/g, '')
  return t && t.length > 3 && t.toLowerCase() !== a.type.toLowerCase() ? unshout(t) : undefined
}

/** One permit per building: the city repeats a permit for inspections and foundations. */
export const buildings = (work: PermitRow[]): PermitRow[] =>
  [...new Map(work.filter((p) => /new construction|manufactured/i.test(p.type)).map((p) => [`${p.address}|${p.value}|${p.sqft}|${p.units}`, p])).values()]

export interface Site { lots: number; acres?: number; zone?: string }

/** Lot sizes and zoning, looked up once per rebuild. */
export function siteFinder(lots: LotRow[], zoning: ZoneRow[], zoneName: (code: string) => string | undefined): (taxlots: string[], point: LngLat) => Site {
  const acres = new Map(lots.map((l) => [l.lot, l.acres]))
  const zones = zoning.map((z) => ({ ...z, box: bounds(vertices(z.shape))! }))
  return (taxlots, point) => {
    const sizes = taxlots.map((t) => acres.get(t))
    const zone = zones.find(({ box: [[w, s], [e, n]], shape }) => point[0] >= w && point[0] <= e && point[1] >= s && point[1] <= n && inPolygon(point, shape))?.zone
    // A lot that has since been split has no size here, so the total would be wrong.
    return { lots: taxlots.length, acres: sizes.length && sizes.every(Boolean) ? sizes.reduce<number>((a, b) => a + b!, 0) : undefined, zone: zone && zoneName(zone) }
  }
}

/** What is being built, from the building permits; before those exist, what is being asked for. */
function lead(r: Records): string | undefined {
  const built = buildings(r.work)
  const sizes = [...new Set(built.map(squareFeet).filter((n) => n !== undefined))].map((n) => n.toLocaleString('en-US'))
  const several = built.length > 1
  if (!r.building) return r.planning.length ? purpose(r.planning[0]!.type) : undefined
  const size = several ? (sizes.length && sizes.length < 6 ? ` of ${list(sizes)} sq ft` : '') : r.sqft ? ` of ${Math.round(r.sqft).toLocaleString('en-US')} sq ft` : ''
  return `${several ? `${built.length} permits for new buildings` : r.building}${size}${r.homes ? `, with ${r.homes.toLocaleString('en-US')} homes` : ''}.`
}

function land({ lots, acres, zone }: Site): string | undefined {
  const zoned = zone && `zoned ${/home|shop/i.test(zone) ? 'for ' : ''}${lowerFirst(zone)}`
  if (!acres) return zoned && `The land is ${zoned}.`
  return `It’s on ${lots === 1 ? 'a tax lot of' : `${lots} tax lots totaling`} ${lotSize(acres)}${zoned ? `, ${zoned}` : ''}.`
}

/** The latest change to an approved plan, with the approval it changes when the city's records name it. */
function change(planning: Application[], approvals: Map<string, ApprovalRow>, today: string): string | undefined {
  const cutoff = new Date(Date.parse(today) - MONTHS * 30.5 * 86_400_000).toISOString().slice(0, 10)
  const latest = planning.filter((a) => isChange(a.type) && (a.decided ?? a.filed ?? '') > cutoff).sort((a, b) => (b.filed ?? '').localeCompare(a.filed ?? ''))[0]
  if (!latest) return undefined
  const original = (latest.title?.match(FILE_NUMBER) ?? []).map((n) => approvals.get(n)).find(Boolean)
    ?? planning.filter((a) => a.decided && a.decided < (latest.filed ?? '') && /site plan|subdivision|partition|design review|land division/i.test(a.type) && !/final plat/i.test(a.type)).sort((a, b) => b.decided!.localeCompare(a.decided!))[0]
  const news = /^approved/i.test(latest.status) && latest.decided ? `The city approved a change to the original plan in ${month(latest.decided)}.`
    : latest.filed && !/^approved/i.test(latest.status) ? `A change to the approved plan was filed in ${month(latest.filed)}. The city lists it as “${latest.status}”.` : undefined
  const about = original && words(original)
  return news && [news, original?.decided && `The plan it changes${about ? `, “${clip(about, 220)}”,` : ''} was approved in ${month(original.decided)}.`].filter(Boolean).join(' ')
}

export interface Records { /** What the main building permit is for. */ building?: string; title: string; homes?: number; sqft?: number; planning: PlanningRow[]; past: ApprovalRow[]; work: PermitRow[]; permit?: PermitRow; site: Site; approvals: Map<string, ApprovalRow> }

export function describe(r: Records, today: string): string | undefined {
  const own = r.work.length ? [...r.work].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)) : r.permit ? [r.permit] : []
  const known = r.title.toLowerCase()
  const said: string[] = []
  const say = (text: string | undefined, max: number) => {
    if (text && text.length > 15 && said.length < 3 && !known.includes(text.toLowerCase()) && !said.some((s) => alike(s, text))) said.push(sentence(clip(text, max)))
  }
  for (const p of own) say(cleanPermitText(p.text), said.length ? 220 : 420)
  // Titles that describe the work, not ones that only name it.
  for (const a of [...r.planning, ...r.past]) { const w = words(a); if (w && w.length > 45) say(w, 300) }
  const changed = change([...r.planning, ...r.past], r.approvals, today)
  const what = changed && !r.building ? undefined : lead(r)
  return [[what, land(r.site)].filter(Boolean).join(' '), ...said, changed].filter(Boolean).join('\n') || undefined
}

/** Permits for matching buildings repeat each other with small changes. */
function alike(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => new Set(s.toLowerCase().match(/[a-z]{3,}/g) ?? [])) as [Set<string>, Set<string>]
  return [...y].filter((w) => x.has(w)).length >= Math.min(x.size, y.size) * 0.6
}

/** Dated events, newest first. */
export function activity(planning: Application[], permits: PermitRow[], kindOf: (p: PermitRow) => string, title: string, today: string, most = 5): Activity[] {
  const events: Activity[] = []
  for (const a of planning) {
    const own = words(a), about = own && !title.toLowerCase().includes(own.toLowerCase()) && !own.toLowerCase().includes(title.toLowerCase()) ? ` “${clip(own, 90)}”` : ''
    const name = `${isChange(a.type) ? 'Change to the approved plan' : unshout(plainKind(a.type))}${about}`
    if (a.filed) events.push({ date: a.filed, text: `${name}: application filed` })
    if (a.decided && /^approved|denied/i.test(a.status)) events.push({ date: a.decided, text: `${name}: ${/denied/i.test(a.status) ? 'denied' : 'approved'}` })
  }
  for (const p of permits) {
    const size = squareFeet(p), what = kindOf(p).replace(/ permit$/, '') + (size ? `, ${size.toLocaleString('en-US')} sq ft` : '')
    if (p.filed) events.push({ date: p.filed, text: `${what}: building permit filed` })
    if (p.issued) events.push({ date: p.issued, text: `${what}: building permit issued` })
  }
  const once = new Map(events.filter((e) => e.date <= today).map((e) => [`${e.date}|${e.text}`, e]))
  return [...once.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, most)
}
