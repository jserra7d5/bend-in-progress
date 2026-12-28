import { describe, expect, it } from 'vitest'
import { createApp, State } from '../server/app.ts'
import { csvCell } from '../server/export.ts'
import { daySpan, EMPTY, facetCounts, type Filter, fromParams, matcher, stageOf, toParams } from '../shared/filter.ts'
import type { Project } from '../shared/types.ts'

const make = (o: Partial<Project>): Project => ({ id: 'x', category: 'development', title: 'Cafe', kind: 'New development', point: [-121.3, 44.05], links: [], agency: 'City of Bend', ...o })
const list = [
  make({ id: 'a', title: 'Riverside Cafe', budget: 6e6, units: 40, start: '2026-07-01', finish: 'Summer 2027', district: 'Old Bend', steps: ['Idea', 'Approved'], step: 1, taxlots: ['171233CD02600'] }),
  make({ id: 'b', kind: 'Partition', start: '2025-01-05', district: 'Larkspur', steps: ['Idea', 'City review'], step: 1 }),
  make({ id: 'c', category: 'parks', title: '=HYPERLINK("x")', kind: 'Park project', budget: 1e6, point: [-121.4, 44.1], start: 'Winter 2024' }),
]
const ids = (f: Partial<Filter>) => list.filter(matcher({ ...EMPTY, ...f })).map((p) => p.id)

describe('matching', () => {
  it('combines rules, and leaves out projects missing the number asked about', () => {
    expect(ids({})).toEqual(['a', 'b', 'c'])
    expect(ids({ minValue: 1e6 })).toEqual(['a', 'c'])
    expect(ids({ minValue: 5e6, stages: ['approved'], districts: ['Old Bend'], startFrom: '2026-06-01' })).toEqual(['a'])
    expect(ids({ stages: ['approved', 'review'] })).toEqual(['a', 'b'])
  })
  it('searches tax lots as well as titles', () => { expect(ids({ q: '171233cd' })).toEqual(['a']) })
  it('treats loose dates as spans', () => {
    expect(daySpan('Summer 2027')).toEqual(['2027-01-01', '2027-12-31'])
    expect(ids({ finishFrom: 2027 })).toEqual(['a'])
    expect(ids({ startTo: '2024-12-31' })).toEqual(['c'])
  })
  it('limits by box and by distance', () => {
    expect(ids({ bbox: [-121.35, 44, -121.2, 44.08] })).toEqual(['a', 'b'])
    expect(ids({ near: { point: [-121.4, 44.1], miles: 0.5 } })).toEqual(['c'])
  })
})
it('counts a facet without its own choices', () => {
  expect(Object.fromEntries(facetCounts(list, { ...EMPTY, kinds: ['Partition'], minValue: 1 }, 'kinds'))).toEqual({ 'New development': 1, 'Park project': 1 })
  expect(stageOf(list[2]!)).toBe('none')
})
it('survives a round trip through a link', () => {
  const f: Filter = { ...EMPTY, q: 'cafe', kinds: ['Site work, small & odd'], minValue: 5, startFrom: '2026-01-01', near: { point: [-121.3, 44.05], miles: 1 } }
  const back = fromParams(new URLSearchParams(toParams(f, ['parks', 'schools']).toString()))
  expect(back.filter).toEqual({ ...f, bbox: undefined })
  expect(back.categories).toEqual(['parks', 'schools'])
})

describe('export', () => {
  const state = new State()
  state.setProjects(list, '')
  const app = createApp(state, () => [])
  it('returns filtered GeoJSON', async () => {
    const got = await (await app.request('/api/export?minValue=1000000&show=development')).json() as { features: { id: string; geometry: object }[] }
    expect(got.features.map((f) => f.id)).toEqual(['a'])
    expect(got.features[0]!.geometry).toEqual({ type: 'Point', coordinates: [-121.3, 44.05] })
  })
  it('writes safe CSV', async () => {
    const res = await app.request('/api/export?format=csv&show=parks&download=1')
    expect(res.headers.get('content-disposition')).toContain('.csv')
    expect(await res.text()).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csvCell(-121.3)).toBe('-121.3')
  })
  it('explains bad queries', async () => {
    for (const q of ['format=xml', 'minValue=lots', 'bbox=1,2', 'show=nope', 'stage=nope', 'startFrom=yesterday']) {
      const res = await app.request(`/api/export?${q}`)
      expect(res.status, q).toBe(400)
      expect((await res.json() as { error: string }).error).toBeTruthy()
    }
  })
})
