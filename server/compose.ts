import { districtAt } from '../shared/filter.ts'
import { anchor, inPolygon, milesBetween, vertices } from '../shared/geo.ts'
import { composeOdot, composeParkPlans, composeRoads, dollars, PARK_STEPS, ROAD_STEPS } from './agency-projects.ts'
import type { Category, Filing, Link, LngLat, Project } from '../shared/types.ts'
import { activity, buildings, describe, siteFinder, type Site } from './story.ts'
import { plainZoning } from './parcel.ts'
import { masterPlans } from './growth.ts'
import { explain, isMinorPlanning, plainKind } from './glossary.ts'
import { clip, cleanAddress, decodeEntities, safeUrl, tenantName, titleCase, unshout } from './lib/text.ts'
import type { ApprovalRow, BondRow, CapitalRow, CityPage, ClosureRow, District, LotRow, PermitRow, PlanningRow, PublicLot, PublicOwner, SchoolSite, ZoneRow } from './sources/city.ts'
import type { CountyRow, RoadRow } from './sources/county.ts'
import type { ApplicationRow, PlanAreaRow } from './sources/growth.ts'
import type { ParkRow } from './sources/parks.ts'
import type { CameraRow, HighwayRow, OdotRow } from './sources/state.ts'

export interface Raw {
  planning: PlanningRow[]; approvals: ApprovalRow[]; lots: LotRow[]; zoning: ZoneRow[]; permits: PermitRow[]; publicLots: PublicLot[]; schoolSites: SchoolSite[]; districts: District[]
  capital: CapitalRow[]; bond: BondRow[]; cityPages: CityPage[]; closures: ClosureRow[]
  parks: ParkRow[]; cameras: CameraRow[]; highway: HighwayRow[]
  planAreas: PlanAreaRow[]; planApplications: ApplicationRow[]; countyFilings: CountyRow[]
  countyRoads: RoadRow[]; odotProjects: OdotRow[]
}

export const CITY_PROJECTS_URL = 'https://bendoregon.gov/city-projects'
const PORTAL = 'https://cityview.ci.bend.or.us/Portal'
export const filingUrl = (system: 'Planning' | 'Permit', number: string): string =>
  `${PORTAL}/${system}/StatusReference?referenceNumber=${encodeURIComponent(number)}`

/** Turn every source's rows into one list of projects. Pure: same input, same output. */
export function compose(raw: Raw): Project[] {
  const plans = masterPlans(raw.planAreas, raw.planApplications)
  const filings = attachPlanFilings(plans, composeFilings(raw))
  const parks = raw.parks.map((p) => composePark(p, filings))
  const absorbed = new Set(parks.flatMap((p) => p.filings?.map((f) => f.number) ?? []))
  const capital = composeCapital(raw.capital, raw.bond, raw.cityPages)
  const projects = [
    ...capital,
    ...composeHighway(raw.highway),
    ...composeOdot(raw.odotProjects, capital),
    ...composeRoads(raw.countyRoads),
    ...plans,
    ...parks,
    ...composeParkPlans(raw.parks.map((p) => p.title)),
    ...filings.filter((p) => !(p.category === 'parks' && p.filings!.some((f) => absorbed.has(f.number)))),
    ...raw.countyFilings.map(composeCounty),
    ...raw.closures.map(composeClosure).filter((p) => p !== undefined),
    ...raw.cameras.map(composeCamera),
  ]
  for (const p of projects) p.district = districtAt(p.point, raw.districts)
  return projects
}

/** A master plan's own application also arrives as an ordinary filing. Move it onto the plan it sits in; return the rest. */
export function attachPlanFilings(plans: Project[], filings: Project[]): Project[] {
  return filings.filter((p) => {
    const plan = p.filings?.every((f) => f.type === 'Major Master Plan') ? plans.find((x) => inPolygon(p.point, x.shape!)) : undefined
    if (plan) plan.filings = [...(plan.filings ?? []), ...p.filings!]
    return !plan
  })
}

// ---------------------------------------------------------------- planning + permits

const PERMIT_STEPS = ['Applied', 'Permit review', 'Permit issued']
const LAND_USE_STEPS = ['Idea', 'City review', 'Approved', 'Building permits', 'Permit issued']
const MAJOR_VALUE = 1_000_000
const MAJOR_UNITS = 5
const PUBLIC_VALUE = 20_000
const HOUSING = /\bhomes?\b|housing|apartment|cottage|commons/i
const BUILDING_WORK = /new construction|addition|demolition|renovation|manufactured/i

const planningStep = (r: PlanningRow): number =>
  /pre-application/i.test(r.type) || /pre-application/i.test(r.status) ? 0 : /^approved/i.test(r.status) ? 2 : 1
const permitIssued = (r: PermitRow): boolean => /issued$|issued\)$|\(s\) issued/i.test(r.status) || /^issued/i.test(r.status)

/** What a filing's own group of rows doesn't hold: the land, and earlier approvals. */
interface Background { siteOf: (taxlots: string[], point: LngLat) => Site; past: Map<number, ApprovalRow[]>; approvals: Map<string, ApprovalRow>; today: string }

export function composeFilings(raw: Pick<Raw, 'planning' | 'permits' | 'publicLots' | 'schoolSites'> & Partial<Pick<Raw, 'approvals' | 'lots' | 'zoning'>>, today = new Date().toISOString().slice(0, 10)): Project[] {
  const past = new Map<number, ApprovalRow[]>()
  for (const a of raw.approvals ?? []) past.set(a.group, [...(past.get(a.group) ?? []), a])
  const background: Background = { past, today, approvals: new Map(raw.approvals?.map((a) => [a.number, a])), siteOf: siteFinder(raw.lots ?? [], raw.zoning ?? [], plainZoning) }
  const lotOwner = new Map(raw.publicLots.map((l) => [l.taxlot, l.owner]))
  const groups = new Map<string, { planning: PlanningRow[]; permits: PermitRow[] }>()
  const group = (key: string) => {
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { planning: [], permits: [] }))
    return g
  }
  for (const r of raw.planning) group(`g${r.group}`).planning.push(r)

  // The city sometimes clones a permit for inspections: same lot, same valuation, new number.
  const cloneKey = new Map<string, string>()
  for (const r of raw.permits) {
    let key = `g${r.group}`
    if (r.taxlot && (r.value ?? 0) >= 100_000) {
      const twin = `${r.taxlot}|${r.value}|${r.sqft}`
      key = cloneKey.get(twin) ?? key
      cloneKey.set(twin, key)
    }
    group(key).permits.push(r)
  }
  return [...groups].map(([key, g]) => composeGroup(key, g.planning, g.permits, lotOwner, raw.schoolSites, background))
}

function composeGroup(key: string, planning: PlanningRow[], permits: PermitRow[], lotOwner: Map<string, PublicOwner>, sites: SchoolSite[], background: Background): Project {
  const plan = [...planning].sort((a, b) => Number(isMinorPlanning(a.type)) - Number(isMinorPlanning(b.type)) || (b.filed ?? '').localeCompare(a.filed ?? ''))[0]
  const work = permits.filter((p) => BUILDING_WORK.test(p.type))
  const permit = [...permits].sort((a, b) => Number(BUILDING_WORK.test(b.type)) - Number(BUILDING_WORK.test(a.type)) || (b.value ?? 0) - (a.value ?? 0))[0]
  const lead = plan ?? permit!
  // Clones repeat a valuation, separate buildings don't, so add up the distinct ones.
  const value = [...new Set(work.map((p) => p.value ?? 0))].reduce((a, b) => a + b, 0) || undefined
  const newHomes = buildings(work).reduce((n, p) => n + (p.units ?? 0), 0)
  const units = Math.max(newHomes, ...permits.map((p) => p.units ?? 0), ...planning.map((p) => p.units ?? 0)) || undefined
  // Permits carry today's owner; the lot table is older, so it only decides when there is no permit.
  const landOwner = permits.length ? permits.find((p) => p.owner)?.owner : planning.map((r) => lotOwner.get(r.taxlot ?? '')).find(Boolean)
  const owner = landOwner && !HOUSING.test([permit && permitKind(permit), ...planning.map((r) => r.title)].join(' ')) ? landOwner : undefined
  const address = cleanAddress(lead.address) ?? cleanAddress(permit?.address)
  const realPlanning = planning.some((p) => !isMinorPlanning(p.type))

  let category: Category = 'permits'
  if (owner && (realPlanning || work.some((p) => (p.value ?? 0) >= PUBLIC_VALUE))) category = owner
  else if (realPlanning || (work.length > 0 && ((value ?? 0) >= MAJOR_VALUE || (units ?? 0) >= MAJOR_UNITS))) category = 'development'

  const issued = permit !== undefined && permitIssued(permit)
  const usesLandSteps = plan !== undefined && !isMinorPlanning(plan.type)
  const step = usesLandSteps
    ? permit ? (issued ? 4 : 3) : planningStep(plan)
    : permit ? (issued ? 2 : 1) : undefined

  const building = permit && (value ?? 0) >= MAJOR_VALUE ? permit : plan ? undefined : permit
  const kind = building ? permitKind(building, owner) : plainKind(plan!.type)
  const place = category === 'schools' ? schoolName(lead.point, [permit?.text, ...planning.map((r) => r.title)].join(' '), sites) : undefined
  const filings: Filing[] = [
    ...planning.map((r) => ({ number: r.number, type: r.type, status: r.status, filed: r.filed, url: filingUrl('Planning', r.number) })),
    ...permits.map((r) => ({ number: r.number, type: r.type, status: r.status, filed: r.filed, url: filingUrl('Permit', r.number) })),
  ].sort((a, b) => (b.filed ?? '').localeCompare(a.filed ?? ''))
  const taxlots = [...new Set([...planning, ...permits].map((r) => r.taxlot).filter((t) => t !== null && /^\d/.test(t)))] as string[]
  const links: Link[] = [
    ...(plan ? [{ label: 'See this application on the City of Bend website', url: filingUrl('Planning', plan.number) }] : []),
    ...(permit ? [{ label: 'See this building permit on the City of Bend website', url: filingUrl('Permit', permit.number) }] : []),
  ]

  const title = place ? `${place}: ${(plan && planTitle(plan)) ?? lowerFirst(kind)}`
    : (building && tenantName(building.text)) ?? (plan && planTitle(plan)) ?? tenantName(permit?.text) ?? (address ? `${kind} at ${address}` : kind)
  const sqft = permit && BUILDING_WORK.test(permit.type) && (permit.sqft ?? 0) >= 100 ? permit.sqft! : undefined
  const current = new Set(planning.map((r) => r.number))
  const past = [...new Set([...planning, ...permits].map((r) => r.group))].flatMap((g) => background.past.get(g) ?? []).filter((a) => !current.has(a.number))
  const routine = category === 'permits'

  return {
    id: key, category, kind, taxlots: taxlots.length ? taxlots : undefined, point: lead.point, address,
    title,
    summary: describe({ building: work.length || !plan ? permit && permitKind(permit, owner) : undefined, title, homes: units && units > 1 ? units : undefined, sqft, planning, past, work, permit, approvals: background.approvals, site: routine ? { lots: 0 } : background.siteOf(taxlots, lead.point) }, background.today),
    activity: activity([...planning, ...past], permits, (p) => permitKind(p, owner), title, background.today, routine ? 2 : 5),
    explainer: plan && !building ? explain(plan.type) : undefined,
    steps: step === undefined ? undefined : usesLandSteps ? LAND_USE_STEPS : PERMIT_STEPS, step,
    status: permit && step !== undefined && step >= (usesLandSteps ? 3 : 0) ? permit.status : lead.status,
    start: [...planning, ...permits].map((r) => r.filed).filter((d) => d !== undefined).sort()[0],
    budget: value, units, sqft,
    filings, agency: 'City of Bend',
    links,
  }
}

/** Prefer the school a filing names over the lot it sits on: some campuses share a lot. */
function schoolName(point: LngLat, text: string, sites: SchoolSite[]): string | undefined {
  const named = sites.find((s) => {
    const core = s.name.replace(/\b(senior|elementary|middle|high|magnet|school)\b.*/i, '').trim()
    return core && new RegExp(`\\b${core.replace(/[^\w ]/g, '.')}\\s+(senior\\s+)?(elementary|middle|high)`, 'i').test(text)
  })
  const written = text.match(/((?:[A-Z][\w.']+ ){1,3}(?:Elementary|Middle|High) School)\b/)?.[1]
  const name = named?.name ?? written ?? sites.find((s) => inPolygon(point, s.shape))?.name
  return name ? titleCase(name.toUpperCase().trim()) : undefined
}

function permitKind(p: PermitRow, owner?: PublicOwner): string {
  if (owner && !HOUSING.test(p.use ?? '')) {
    if (/new construction/i.test(p.type)) return 'New building or facility'
    if (/addition/i.test(p.type)) return 'Building addition'
    if (/renovation/i.test(p.type)) return 'Remodel'
  }
  if (/accessory dwelling/i.test(p.use ?? '') && BUILDING_WORK.test(p.type) && !/demolition/i.test(p.type)) return 'Accessory dwelling unit (ADU)'
  const use = /multifamily/i.test(p.use ?? '') ? 'apartment building' : /single|duplex|residential|dwelling|town/i.test(p.use ?? '') ? 'home' : /commercial|industrial/i.test(p.use ?? '') ? 'commercial building' : 'building'
  if (/new construction/i.test(p.type)) return `New ${use}`
  if (/addition/i.test(p.type)) return `Addition to a ${use}`.replace('a apartment', 'an apartment')
  if (/demolition/i.test(p.type)) return 'Demolition'
  if (/renovation/i.test(p.type)) return `Remodel of a ${use}`.replace('a apartment', 'an apartment')
  return `${p.type} permit`.replace(/permit permit$/i, 'permit')
}

function planTitle(p: Pick<PlanningRow, 'title' | 'type'>): string | undefined {
  const t = p.title?.replace(/\s+/g, ' ')
    .replace(/^(modification of approval|type i+ [\w/ ]*application for|site plan review for)\s*[-–:]?\s*/i, '')
    .replace(/\s*[-–,]?\s*\bPL[A-Z]{2,}\d{6,}\b/g, '').replace(/\(\s*\)/g, '').replace(/[\s–-]+$/, '').trim()
    .replace(/^[a-z]/, (c) => c.toUpperCase())
  // Some rows just repeat the application type or cite another file number.
  if (!t || t.length < 4 || t.toLowerCase() === p.type.toLowerCase()) return undefined
  return clip(unshout(t), 110)
}

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

// ---------------------------------------------------------------- city capital projects

const CAPITAL_STEP: Record<string, number> = { planning: 0, pending: 0, design: 1, construction: 2, warranty: 3, completed: 3, complete: 3 }
const UTILITY_KIND: Record<string, string> = {
  WaterDistribution: 'Water line project', WaterTransmission: 'Water line project', WaterProduction: 'Water supply project',
  Collections: 'Sewer project', Stormwater: 'Stormwater project', WaterReclamation: 'Wastewater treatment project', Facilities: 'City facility',
}

export function composeCapital(capital: CapitalRow[], bond: BondRow[], pages: CityPage[]): Project[] {
  const usedBond = new Set<BondRow>()
  const out: Project[] = []
  for (const c of capital) {
    const b = bond.find((x) => (x.code && x.code === c.code) || x.name === c.name)
    if (b) usedBond.add(b)
    const project = capitalProject(c, b, pages)
    if (project) out.push(project)
  }
  for (const b of bond) {
    if (usedBond.has(b) || /completed|canceled|cancelled/i.test(b.status)) continue
    const project = capitalProject(undefined, b, pages)
    if (project) out.push(project)
  }
  return out
}

function capitalProject(c: CapitalRow | undefined, b: BondRow | undefined, pages: CityPage[]): Project | undefined {
  const transport = !c || c.type === 'Transportation'
  // Bond records trace the actual street; the infrastructure layer is a wide buffer around it.
  const shape = transport && b ? b.shape : c?.shape ?? b!.shape
  const point = anchor(shape)
  if (!point) return undefined
  const name = (c?.name ?? b!.name).replace(/\s*\\\s*/g, ' & ').replace(/\bMkt\b/g, 'Market').replace(/\bRAB\b/g, 'Roundabout').replace(/\bSteet\b/g, 'Street')
  const page = matchPage(name, [c?.page, b?.page], pages)
  // Addresses from the city's old website can't be trusted to still work; other agencies' links can.
  const url = page?.url ?? [c?.page, b?.page].map(safeUrl).find((u) => u && !new URL(u).hostname.endsWith('bendoregon.gov')) ?? CITY_PROJECTS_URL
  const step = CAPITAL_STEP[(c?.phase ?? b!.status).toLowerCase()]
  const contact = c?.contact.name ? c.contact : undefined
  const text = decodeEntities((c?.text ?? b?.text ?? '').replace(/\s+/g, ' ').trim())
  return {
    id: `city-${c?.code ?? b?.code ?? slugify(name)}`, category: transport ? 'transportation' : 'utilities', title: name,
    kind: transport ? (b ? 'Voter-approved street project' : 'Street project') : UTILITY_KIND[c?.type ?? ''] ?? 'City project',
    summary: text ? clip(text, 600) : undefined, point, shape,
    steps: step === undefined ? undefined : ROAD_STEPS, step, status: c?.phase ?? b?.status,
    start: b?.start ?? c?.start, finish: b?.finish ?? c?.finish,
    budget: b?.budget ?? undefined, percentComplete: step !== undefined && step < 3 ? b?.percent ?? undefined : undefined,
    contact, agency: 'City of Bend', updated: page?.updated,
    links: [{ label: url === CITY_PROJECTS_URL ? 'City of Bend construction projects' : 'Read more on the City of Bend website', url }],
  }
}

const STOP = new Set(['project', 'projects', 'improvement', 'improvements', 'corridor', 'the', 'and', 'of', 'to', 'at', 'street', 'st', 'avenue', 'ave', 'road', 'rd', 'drive', 'ne', 'nw', 'se', 'sw', 'midtown', 'east', 'new', 'extension', 'pedestrian', 'bicycle', 'safety'])
const ORDINALS: Record<string, string> = { second: '2nd', third: '3rd', fourth: '4th' }
const tokens = (s: string): Set<string> =>
  new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((t) => ORDINALS[t] ?? (t.length > 5 ? t.replace(/s$/, '') : t)).filter((t) => t.length > 1 && !STOP.has(t)))
const slugOf = (url: string | null | undefined): string | undefined => safeUrl(url)?.split(/[?#]/)[0]!.replace(/\/$/, '').split('/').pop()
/** Old page names that changed when the city moved to its new website. */
const MOVED: Record<string, string> = { 'midtown-ped-bike-crossings': 'midtown-crossing-project' }
const sameSlug = (page: CityPage, url: string | null | undefined): boolean => {
  const slug = MOVED[slugOf(url) ?? ''] ?? slugOf(url)
  return slug !== undefined && slug.length > 8 && (page.slug === slug || page.slug.startsWith(`${slug}-`))
}
/** A road project must not link to the sewer project on the same street. */
const UTILITY_WORDS = ['sewer', 'water', 'waterline', 'pump', 'pipe']
const slugify = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/**
 * Find the city's current web page for a project. The GIS records mostly hold addresses from the
 * old website, and at least one points at the wrong project, so a slug only counts if the names agree.
 */
export function matchPage(name: string, urls: (string | null | undefined)[], pages: CityPage[]): CityPage | undefined {
  const want = tokens(name)
  for (const url of urls) {
    const page = pages.find((p) => p.slug === slugOf(url)) ?? pages.find((p) => sameSlug(p, url))
    if (!page) continue
    if (url!.includes('/construction-projects/') || MOVED[slugOf(url)!] || [...tokens(page.title)].some((t) => want.has(t))) return page
  }
  if (!want.size) return undefined
  return pages
    .map((page) => ({ page, has: tokens(page.title) }))
    .filter(({ page, has }) => !page.completed && !/comment-form|open-house|survey|planning$/.test(page.slug) && [...want].every((t) => has.has(t))
      && !UTILITY_WORDS.some((w) => has.has(w) && !want.has(w)))
    .sort((a, b) => a.has.size - b.has.size)[0]?.page
}

// ---------------------------------------------------------------- state highways, parks, closures, cameras

function composeHighway(rows: HighwayRow[]): Project[] {
  // TripCheck lists each direction or segment separately; one notice is one project.
  const byNotice = new Map<string, HighwayRow[]>()
  for (const r of rows) byNotice.set(`${r.route}|${r.text}`, [...(byNotice.get(`${r.route}|${r.text}`) ?? []), r])
  return [...byNotice.values()].map((group) => {
    const r = group[0]!
    const page = safeUrl(r.page)
    return {
      id: `odot-${r.id}`, category: 'transportation', title: `${r.route.replace('-', ' ')} ${r.name.toLowerCase()}`, kind: 'State highway work',
      summary: r.text || undefined, point: r.points[0]!, status: 'Active notice', agency: 'Oregon Department of Transportation', updated: r.updated,
      links: [
        ...(page ? [{ label: 'Read more on the ODOT website', url: page }] : []),
        { label: 'Live conditions on TripCheck', url: 'https://tripcheck.com' },
      ],
    }
  })
}

/** The county decides what is built outside Bend's boundary. Its status is one word, so there are no stages to show. */
export function composeCounty(r: CountyRow): Project {
  const kind = `County ${r.type.toLowerCase()} application`, title = planTitle(r)
  return {
    id: `county-${r.number}`, category: r.owner, kind, title: !title ? `${r.place}: ${kind.toLowerCase()}` : title.toLowerCase().includes(r.place.toLowerCase()) ? title : `${r.place}: ${title}`,
    explainer: explain(r.type)?.replace(/\bcity\b/g, 'county'), address: cleanAddress(r.address?.replace(/\s+(\w+),\s*OR\b.*$/i, '')), taxlots: [r.taxlot], point: r.point,
    status: unshout(r.status).replace(/(?<=\w )[A-Z](?=[a-z])/g, (c) => c.toLowerCase()), start: r.filed,
    filings: [{ number: r.number, type: r.type, status: r.status, filed: r.filed, url: r.url }],
    agency: 'Deschutes County', links: [{ label: 'See this application on the state’s permit website', url: r.url }],
  }
}

function composePark(p: ParkRow, filings: Project[]): Project {
  const nearby = filings.filter((f) => f.category === 'parks' && milesBetween(f.point, p.point) < 0.3)
  const open = /(complete|now open)!?$/i.test(p.title)
  const phase = open ? 4 : p.phase
  return {
    id: `park-${p.slug}`, category: 'parks', title: p.title.replace(/\s+–\s+(under construction|complete|now open)!?$/i, ''),
    kind: p.trail ? 'Trail project' : 'Park project', summary: p.text, address: p.address, point: p.point,
    steps: phase === undefined ? undefined : PARK_STEPS, step: phase, status: phase === undefined ? undefined : PARK_STEPS[phase],
    finish: open ? undefined : p.finish, budget: dollars(p.funding), filings: nearby.flatMap((f) => f.filings ?? []),
    activity: nearby.flatMap((f) => f.activity ?? []).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    agency: 'Bend Park & Recreation District', links: [{ label: 'Read more on the parks district website', url: p.url }],
  }
}

function composeClosure(c: ClosureRow): Project | undefined {
  const point = anchor(c.shape)
  if (!point) return undefined
  const street = c.street ? titleCaseStreet(c.street) : 'Road'
  return {
    id: `closure-${c.id}`, category: 'closures', title: `${street}: ${c.full ? 'closed' : 'lane closures'}`, kind: c.full ? 'Road closed' : 'Partly closed',
    summary: c.text?.trim() || c.name || undefined, point, shape: c.shape, status: c.name ?? undefined, start: c.start, finish: c.finish,
    agency: 'City of Bend', links: [{ label: 'City of Bend weekly road report', url: 'https://bendoregon.gov/traffic' }],
  }
}
const titleCaseStreet = (s: string): string => cleanAddress(s) ?? s

const composeCamera = (c: CameraRow): Project => {
  const link: Link = { label: 'Open TripCheck', url: 'https://tripcheck.com' }
  return { id: `camera-${c.id}`, category: 'cameras', title: c.title, kind: 'Live road camera', point: c.point, image: c.image, agency: 'Oregon Department of Transportation', links: [link] }
}

/** Used by tests to assert that nothing lands outside the area. */
export const allPoints = (p: Project) => (p.shape ? vertices(p.shape) : [p.point])
