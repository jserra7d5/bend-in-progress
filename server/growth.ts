import type { Geometry, Position } from 'geojson'
import { anchor, bounds, shapeAcres, vertices } from '../shared/geo.ts'
import type { AreaInfo, Link, Project } from '../shared/types.ts'
import { datasetPage } from './lib/arcgis.ts'
import { cleanAddress } from './lib/text.ts'
import { PLAN_FIGURES, type PlanFigures } from './plan-figures.ts'
import type { PlaceRow } from './sources/county.ts'
import type { ApplicationRow, BoundaryRow, ExpansionRow, PlanAreaRow } from './sources/growth.ts'

/** Turns raw growth rows into named, plainly described map areas, and master plan rows into projects. */
export interface Area { info: AreaInfo; shape: Geometry }

const acres = (n: number): string => `${n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 1 : 0 })} acres`
const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const month = (iso: string): string => new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const applicationLink = (number: string): Link => ({ label: `City file ${number}`, url: `https://cityview.ci.bend.or.us/Portal/Planning/StatusReference?referenceNumber=${number}` })

export const boundary = (name: string, rows: BoundaryRow[]): Area[] =>
  rows.map((r) => ({ shape: r.shape, info: { id: slug(name), name, status: '', text: '', facts: [['Size', acres(r.acres)]], links: [] } }))

/** The city's shorthand, spelled out. */
const EXPANSION_NAMES: Record<string, string> = { NorthEast: 'Northeast', 'NorthEast - Rock Ridge Park': 'Northeast, Rock Ridge Park', 'Southwest - Alpine Park': 'Southwest, Alpine Park', HB4079: 'House Bill 4079 pilot site' }
const EXPANSION_PLANS: Record<string, string> = { 'City Initiated Area Plan': 'Area plan led by the city', 'Master Plan': 'Master plan by the developer', 'State Initiated UGB Expansion': 'Expansion started by the state legislature' }

export const expansionAreas = (rows: ExpansionRow[]): Area[] => rows.map((r) => {
  const name = EXPANSION_NAMES[r.name] ?? r.name
  const facts: [string, string][] = [['Size', acres(r.acres)]]
  if (r.effective) facts.push(['Added', month(r.effective)])
  if (r.plan && EXPANSION_PLANS[r.plan]) facts.push(['How it is planned', EXPANSION_PLANS[r.plan]!])
  if (r.ordinance) facts.push(['Ordinance', r.ordinance])
  return { shape: r.shape, info: {
    id: slug(name), name, label: acres(r.acres), status: 'UGB expansion area', text: 'This land has already been added to Bend’s urban growth boundary, so it can be annexed and built on once it is planned.', facts,
    links: [{ label: 'City data on expansion areas', url: datasetPage('6b476dbcc7504e95a0208dbb6eb7ae60') }],
  } }
})

/** Pages the parks district has for its parks outside the boundary. */
const PARK_PAGES: Record<string, string> = {
  'big-sky-park-sports-complex': 'big-sky-park-luke-damon-sports-complex', 'riley-ranch-nature-reserve': 'riley-ranch-nature-reserve', 'tillicum-park-chase-ranch': 'tillicum-parkchase-ranch',
}

export const outsidePlaces = (rows: PlaceRow[]): Area[] => rows.map((r) => {
  const id = slug(r.name), park = r.owner === 'parks', page = PARK_PAGES[id]
  return { shape: r.shape, info: {
    id, name: r.name, label: park ? 'Park' : 'School', status: park ? 'Park land outside the urban growth boundary' : 'School outside the urban growth boundary',
    text: `${park ? 'Bend Park & Recreation District land' : 'A school'} just outside Bend’s urban growth boundary, where Deschutes County reviews what is built. This is the place itself. If a project is planned here, it has its own pin.`,
    facts: [...(r.address ? [['Address', cleanAddress(r.address)!] as [string, string]] : []), ['Size', acres(shapeAcres(r.shape))]],
    links: [
      ...(page ? [{ label: 'This park on the parks district website', url: `https://www.bendparksandrec.org/park/${page}/` }] : []),
      { label: park ? 'County data on parks' : 'County data on schools', url: datasetPage(park ? '8b9b22501a2d4d70b8f1b0d61c2277ae' : '957966e7232947798f3701a47c266688') },
    ],
  } }
})

const ONE_TIME: Link = { label: 'City page on the one-time expansion', url: 'https://bendoregon.gov/departments/community-development/growth-management/previous-projects/one-time-urban-growth-boundary-expansion-senate-bill-1537/' }
const PROPOSALS: Link = { label: 'City summary of both proposals, 2024', url: 'https://storymaps.arcgis.com/stories/a5dd742cd0e948eabe5b741770d948f0' }

/** The two sites offered under Senate Bill 1537, by application number. */
const SITES: Record<string, Pick<AreaInfo, 'label' | 'status' | 'text' | 'facts' | 'links'>> = {
  PLCITY20240560: {
    label: 'Not selected', status: 'Considered in 2024, not selected',
    text: 'One of two sites offered to the city in 2024 for a one-time boundary expansion. The City Council chose the other one, Caldera Ranch.',
    facts: [['Homes proposed', '1,012, about two-thirds single homes and townhomes and one-third apartments'], ['Commercial', '3 acres'], ['Parks and open space', '13.2 acres']], links: [PROPOSALS, ONE_TIME],
  },
  PLCITY20240575: {
    label: 'Selected by the city', status: 'Selected by the city in 2024',
    text: 'The City Council picked this site for a one-time boundary expansion and adopted the expansion in September 2026. Deschutes County and the state also have to act before the boundary moves. Check the city’s page for the latest.',
    facts: [['Homes proposed', 'At least 716'], ['Commercial', '2.6 acres'], ['Parks and open space', '9.2 acres']], links: [ONE_TIME, PROPOSALS],
  },
}

export const consideredSites = (rows: ApplicationRow[]): Area[] => rows.map((r) => {
  const known = SITES[r.number], name = r.title ?? `Application ${r.number}`
  return { shape: r.shape, info: {
    id: slug(name), name, label: known?.label ?? 'Under review', status: known?.status ?? 'Boundary expansion under review',
    text: known?.text ?? 'Someone has asked the city to add this land to the urban growth boundary. No decision has been made.',
    facts: [['Size', acres(r.acres)], ...(known?.facts ?? [])], links: [...(known?.links ?? []), applicationLink(r.number)],
  } }
})

/** "Petrosa Master Planned Development" and "Petrosa Major Community Master Plan" are both "Petrosa". */
export const planName = (raw: string): string => raw.replace(/\s*[-/]?\s*(major|minor)?\s*(community)?\s*master plan(ned)?( (development|area))?.*$/i, '').trim() || raw.trim()

const NOT_LISTED = 'Not listed'

function planFacts(f: PlanFigures | undefined, size: number): [string, string][] {
  const homes = f?.homes, mix = homes?.mix?.map(([type, n]) => `${n.toLocaleString('en-US')} ${type}`).join(', ')
  return [
    ['Size', acres(f?.acres ?? size)],
    ['Homes', homes?.total ?? NOT_LISTED],
    ...(mix || homes?.detail ? [['Types of homes', mix ?? homes!.detail!] as [string, string]] : []),
    ['Commercial', f?.commercial ?? NOT_LISTED],
    ['Industrial and employment', f?.industrial ?? NOT_LISTED],
    ['Schools', f?.schools ?? NOT_LISTED],
    ['Parks and open space', f?.parks ?? NOT_LISTED],
  ]
}

const PLAN_STEPS = ['City review', 'Approved']

function toProject(name: string, size: number, shape: Geometry, own: Pick<Project, 'step' | 'status' | 'links'> & Partial<Project>): Project {
  const f = PLAN_FIGURES[name]
  return {
    id: `plan-${slug(name)}`, category: 'plans', title: name, kind: 'Master plan', agency: 'City of Bend', point: anchor(shape)!, shape, steps: PLAN_STEPS,
    explainer: 'A plan for how a whole area will be laid out, with its homes, shops, schools, parks and streets. Each building still needs its own permits.',
    label: [acres(f?.acres ?? size), f?.homes?.short].filter(Boolean).join(', '),
    // One number for sorting and filtering: the lowest the document gives. The facts keep its exact words.
    units: Number(f?.homes?.total.match(/[\d,]+/)?.[0].replace(',', '')) || undefined,
    ...own,
    summary: [own.summary, f?.note].filter(Boolean).join(' ') || undefined,
    facts: [...planFacts(f, size), ...(own.facts ?? [])], links: [...(f?.links ?? []), ...own.links],
  }
}

const polygons = (g: Geometry): Position[][][] => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [])

/** Adopted plans first, then applications the city hasn't decided. One project per plan, however many pieces it was drawn in. */
export function masterPlans(rows: PlanAreaRow[], applications: ApplicationRow[]): Project[] {
  const byName = new Map<string, PlanAreaRow[]>()
  for (const r of rows) byName.set(planName(r.name), [...(byName.get(planName(r.name)) ?? []), r])
  const adopted = [...byName].map(([name, all]) => {
    // Rows with a subarea sit inside the outline; they stand in for it only when there is none.
    const outlines = all.some((r) => !r.subarea) ? all.filter((r) => !r.subarea) : all
    // The city has drawn some outlines twice.
    const whole = [...new Map(outlines.map((r) => [bounds(vertices(r.shape))!.flat().map((n) => n.toFixed(3)).join(), r])).values()]
    const when = [...new Set(whole.flatMap((r) => (r.adopted ? [r.adopted.replace('Sepetember', 'September')] : [])))].join('; ')
    return toProject(name, whole.reduce((n, r) => n + r.acres, 0), { type: 'MultiPolygon', coordinates: whole.flatMap((r) => polygons(r.shape)) }, {
      step: 1, status: 'Approved', facts: when ? [['Adopted', when]] : [], links: [{ label: 'City data on planned districts', url: datasetPage('2747c03f02e9480496fe566a1b51fa1a') }],
    })
  })
  const pending = applications.filter((r) => !byName.has(planName(r.title ?? r.number))).map((r) => toProject(planName(r.title ?? r.number), r.acres, r.shape, {
    step: 0, status: r.status, start: r.filed, summary: 'The city has this application but has not approved it, so the numbers may change.', links: [applicationLink(r.number)],
  }))
  return [...adopted.sort((a, b) => a.title.localeCompare(b.title)), ...pending]
}
