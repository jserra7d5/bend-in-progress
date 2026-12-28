import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { stageOf } from '../shared/filter.ts'
import { attachPlanFilings } from '../server/compose.ts'
import { consideredSites, expansionAreas, masterPlans, planName } from '../server/growth.ts'
import { PLAN_FIGURES } from '../server/plan-figures.ts'

const seed = (id: string) => { const s = JSON.parse(gunzipSync(readFileSync(`data/seed/${id}.json.gz`)).toString()); return Array.isArray(s) ? s : s.rows ?? s.data }
const plans = masterPlans(seed('master-plans'), seed('master-plan-applications'))
const names = plans.map((p) => p.title)
const box = (x: number) => ({ type: 'Polygon' as const, coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] })
const row = { acres: 10, adopted: null, subarea: null } as never as Parameters<typeof masterPlans>[0][number]
const application = { number: 'PL1', status: 'Under review', filed: null, acres: 5, shape: box(5) } as never as Parameters<typeof masterPlans>[1][number]

describe('master plans', () => {
  it.each([
    ['Petrosa Master Planned Development', 'Petrosa'], ['Petrosa Major Community Master Plan', 'Petrosa'],
    ['Discovery West', 'Discovery West'], ['Caldera Ranch - Major Master Plan', 'Caldera Ranch'],
  ])('%s is called %s', (raw, name) => expect(planName(raw)).toBe(name))

  it('lists each plan once, and counts an outline drawn twice only once', () => {
    expect(new Set(names).size).toBe(names.length)
    const [plan, ...rest] = masterPlans([{ ...row, name: 'Elm Master Plan', shape: box(0) }, { ...row, name: 'Elm Master Planned Development', shape: box(0) }], [])
    expect(rest).toEqual([])
    expect(plan!.facts![0]).toEqual(['Size', '10 acres'])
  })
  it('keeps undecided applications apart from adopted plans', () => {
    const both = masterPlans([{ ...row, name: 'Elm Master Plan', shape: box(0) }], [{ ...application, title: 'Elm Master Plan' }, { ...application, title: 'Oak Master Plan' }])
    expect(both.map((p) => [p.title, stageOf(p)])).toEqual([['Elm', 'approved'], ['Oak', 'review']])
  })
  it('says so when a figure is not known', () => {
    const [oak] = masterPlans([], [{ ...application, title: 'Oak Master Plan' }])
    expect(oak!.facts).toContainEqual(['Homes', 'Not listed'])
    expect(oak!.label).toBe('5 acres')
  })
  it('every set of figures belongs to a plan on the map, and has a source', () => {
    for (const [name, f] of Object.entries(PLAN_FIGURES)) {
      expect(names).toContain(name)
      expect(f.links.length, name).toBeGreaterThan(0)
      if (f.homes?.mix) expect(f.homes.mix.reduce((n, [, homes]) => n + homes, 0), name).toBe(f.homes.planned)
    }
  })
})

describe('a plan’s own application', () => {
  const filing = (type: string) => ({ id: 'g1', category: 'development', title: 'Oak Master Plan', point: [5.5, 0.5], filings: [{ number: 'PL1', type, status: '', url: '' }] }) as never as Parameters<typeof attachPlanFilings>[1][number]
  it('moves onto the plan instead of showing twice', () => {
    const oak = masterPlans([], [{ ...application, title: 'Oak Master Plan' }])
    expect(attachPlanFilings(oak, [filing('Major Master Plan')])).toEqual([])
    expect(oak[0]!.filings!.map((f) => f.number)).toEqual(['PL1'])
  })
  it('leaves ordinary projects inside a plan alone', () => {
    expect(attachPlanFilings(masterPlans([], [{ ...application, title: 'Oak Master Plan' }]), [filing('Site Plan')])).toHaveLength(1)
  })
})

describe('growth areas', () => {
  it('have distinct ids, names and links', () => {
    for (const areas of [expansionAreas(seed('expansion-areas')), consideredSites(seed('considered-sites'))]) {
      expect(areas.length).toBeGreaterThan(0)
      expect(new Set(areas.map((a) => a.info.id)).size).toBe(areas.length)
      for (const { info } of areas) { expect(info.name).toBeTruthy(); expect(info.links.length).toBeGreaterThan(0) }
    }
  })
})
