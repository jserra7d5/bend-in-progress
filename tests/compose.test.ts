import { describe, expect, it } from 'vitest'
import { composeCapital, composeFilings, filingUrl, matchPage } from '../server/compose.ts'
import { classifyOwner, type BondRow, type CapitalRow, type CityPage, type PermitRow, type PlanningRow } from '../server/sources/city.ts'

const plan = (o: Partial<PlanningRow> = {}): PlanningRow => ({ group: 1, number: 'PLSPR20260001', title: 'Riverside Cafe', type: 'Site Plan New Development', status: 'Administrative Review', review: null, units: null, address: '1 NW WALL ST, BEND, OR 97703', taxlot: 'A', filed: '2026-01-01', point: [-121.3, 44.05], ...o })
const permit = (o: Partial<PermitRow> = {}): PermitRow => ({ group: 2, number: 'PRNC202600001', text: 'New building', type: 'New Construction/Installation', status: 'Permit(s) Issued', use: 'Commercial or Industrial', value: 2_000_000, units: null, sqft: 9000, address: '2 NW WALL ST, BEND, OR 97703', taxlot: 'B', filed: '2026-02-01', point: [-121.3, 44.05], ...o })
const run = (planning: PlanningRow[], permits: PermitRow[], publicLots: { taxlot: string; owner: 'schools' | 'parks' }[] = []) => composeFilings({ planning, permits, publicLots, schoolSites: [] })

describe('filings', () => {
  it('joins an application and its permits into one project', () => {
    const [p, ...others] = run([plan()], [permit({ group: 1, status: 'In Plan Check' })])
    expect(others).toHaveLength(0)
    expect(p).toMatchObject({ category: 'development', title: 'Riverside Cafe', status: 'In Plan Check', budget: 2_000_000 })
    expect(p!.steps![p!.step!]).toBe('Building permits')
    expect(p!.filings!.map((f) => f.number).sort()).toEqual(['PLSPR20260001', 'PRNC202600001'])
    expect(p!.links[0]!.url).toBe(filingUrl('Planning', 'PLSPR20260001'))
  })
  it('collapses permits cloned for inspections without double-counting the value', () => {
    const got = run([], [permit(), permit({ group: 3, number: 'PRNC202600002' })])
    expect(got).toHaveLength(1)
    expect(got[0]!.budget).toBe(2_000_000)
  })
  it('keeps routine work out of the main layers', () => {
    expect(run([], [permit({ value: 5000, type: 'Electrical' })])[0]!.category).toBe('permits')
    expect(run([plan({ type: 'Temporary banner sign registrations' })], [])[0]!.category).toBe('permits')
  })
  it('files public work under schools or parks, but not housing on public land', () => {
    expect(run([], [permit({ owner: 'schools' })])[0]!.category).toBe('schools')
    const lots = [{ taxlot: 'A', owner: 'schools' as const }]
    expect(run([plan()], [], lots)[0]!.category).toBe('schools')
    expect(run([plan({ title: '15-unit affordable housing' })], [], lots)[0]!.category).toBe('development')
  })
  it('recognises public owners and nobody else', () => {
    expect(classifyOwner('ADMINISTRATIVE SCHOOL DISTRICT #1')).toBe('schools')
    expect(classifyOwner('BEND METROPOLITAN PARK AND RECREATION...')).toBe('parks')
    expect(classifyOwner('SMITH, JANE')).toBeUndefined()
  })
})

const page = (slug: string, title: string, completed = false): CityPage => ({ slug, title, url: `https://bendoregon.gov/construction-projects/${slug}/`, updated: '2026-12-01', completed })
const pages = [
  page('awbrey-butte-waterline-improvement-project', 'Awbrey Butte Waterline Improvement Project', true),
  page('portland-avenue-pedestrian-and-bicycle-improvements', 'Portland Avenue Safety Improvements Project'),
  page('cooley-sewer-improvements', 'Cooley Sewer Improvements & Phoenix Pump Station Decommissioning'),
  page('neff-pedestrian-bicycle-improvements', 'Neff Pedestrian & Bicycle Improvements Project'),
]

describe('city web pages', () => {
  it('follows an old address to the new page', () => {
    expect(matchPage('Neff Corridor Improvements', ['https://www.bendoregon.gov/services/city-projects/neff-pedestrian-bicycle-improvements'], pages)?.slug).toBe('neff-pedestrian-bicycle-improvements')
  })
  it('ignores an address that belongs to a different project', () => {
    expect(matchPage('Portland Avenue Corridor Improvements', ['https://www.bendoregon.gov/services/city-projects/awbrey-butte-waterline-improvement-project'], pages)?.slug).toBe('portland-avenue-pedestrian-and-bicycle-improvements')
  })
  it('does not send a road project to a sewer page', () => {
    expect(matchPage('Cooley Road Extension', [null], pages)).toBeUndefined()
  })
})

it('merges bond dashboard money into the matching city project', () => {
  const shape = { type: 'MultiLineString' as const, coordinates: [[[-121.3, 44], [-121.29, 44]]] }
  const c: CapitalRow = { code: '1X', name: 'Neff Corridor Improvements', type: 'Transportation', phase: 'Construction', status: null, text: 'Paths', page: null, contact: {}, shape }
  const b: BondRow = { code: '1X', name: 'Neff', status: 'Construction', text: null, page: null, budget: 4_000_000, percent: 86, updated: null, shape }
  const got = composeCapital([c], [b, { ...b, code: '2', name: 'Done', status: 'Completed' }], pages)
  expect(got).toHaveLength(1)
  expect(got[0]).toMatchObject({ category: 'transportation', budget: 4_000_000, percentComplete: 86, step: 2 })
})

it('gives accessory dwelling units their own type', () => {
  const kind = (o: Partial<PermitRow>) => run([], [permit({ use: 'Accessory Dwelling Unit', value: 200_000, ...o })])[0]!.kind
  expect(kind({})).toBe('Accessory dwelling unit (ADU)')
  expect(kind({ type: 'Renovation/Alteration' })).toBe('Accessory dwelling unit (ADU)')
  expect(kind({ type: 'Electrical' })).toBe('Electrical permit')
})
