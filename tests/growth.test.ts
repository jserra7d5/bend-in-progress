import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { consideredSites, expansionAreas, masterPlans, planName } from '../server/growth.ts'
import { PLAN_FIGURES } from '../server/plan-figures.ts'

const seed = (id: string) => { const s = JSON.parse(gunzipSync(readFileSync(`data/seed/${id}.json.gz`)).toString()); return Array.isArray(s) ? s : s.rows ?? s.data }
const plans = masterPlans(seed('master-plans'), seed('master-plan-applications'))
const names = plans.map((p) => p.info.name)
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
    expect(plan!.info.facts[0]).toEqual(['Size', '10 acres'])
  })
  it('keeps undecided applications apart from adopted plans', () => {
    const both = masterPlans([{ ...row, name: 'Elm Master Plan', shape: box(0) }], [{ ...application, title: 'Elm Master Plan' }, { ...application, title: 'Oak Master Plan' }])
    expect(both.map((p) => [p.info.name, p.info.status])).toEqual([['Elm', 'Adopted master plan'], ['Oak', 'Master plan application']])
  })
  it('says so when a figure is not known', () => {
    const [oak] = masterPlans([], [{ ...application, title: 'Oak Master Plan' }])
    expect(oak!.info.facts).toContainEqual(['Homes', 'Not listed'])
    expect(oak!.info.label).toBe('5 acres')
  })
  it('every set of figures belongs to a plan on the map, and has a source', () => {
    for (const [name, f] of Object.entries(PLAN_FIGURES)) {
      expect(names).toContain(name)
      expect(f.links.length, name).toBeGreaterThan(0)
      if (f.homes?.mix) expect(f.homes.mix.reduce((n, [, homes]) => n + homes, 0), name).toBe(f.homes.planned)
    }
  })
})

describe('growth areas', () => {
  it('have distinct ids, names and links', () => {
    for (const areas of [expansionAreas(seed('expansion-areas')), consideredSites(seed('considered-sites')), plans]) {
      expect(areas.length).toBeGreaterThan(0)
      expect(new Set(areas.map((a) => a.info.id)).size).toBe(areas.length)
      for (const { info } of areas) { expect(info.name).toBeTruthy(); expect(info.links.length).toBeGreaterThan(0) }
    }
  })
})
