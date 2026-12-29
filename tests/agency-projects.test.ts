import { expect, it } from 'vitest'
import { composeOdot, composeParkPlans, composeRoads, dollars } from '../server/agency-projects.ts'
import { PARK_PLANS } from '../server/parks-plan.ts'
import { openRoads } from '../server/sources/county.ts'
import { parseOdot } from '../server/sources/state.ts'
import type { Project } from '../shared/types.ts'

const item = (number: string, stat = 'Design Phase') => ({
  Title: 'U.S. 97:  Romaine Village Way to Lava Butte', Project_x0020_Number: number, Project_x0020_Current_x0020_stat: stat, Project_x0020_City: null, Project_x0020_Description: 'Repaving.', Project_x0020_About: null,
  Project_x0020_Cost_x0020_and_x00: '<p>Estimated cost&#58; $8.2 million.</p>', Project_x0020_Schedule: '<p>Design&#58; 2026<br></p><p>Construction&#58;</p><ul><li>Spring 2028.</li></ul>', Modified: '2026-12-04T00:00:00Z',
})
const road = { name: 'WARD RD: STEVENS RD TO GOSNEY RD', type: 'PAVEMENT PRESERVATION', year: '2027', point: [-121.2, 44.02] as [number, number] }

it('reads dollars as agencies write them', () => {
  expect(['$8.2 million', '$10,240,000.00', 'Cost: $701,000.', 'To be decided', undefined].map(dollars)).toEqual([8_200_000, 10_240_000, 701_000, undefined, undefined])
})
it('keeps ODOT projects that are open and have a place', () => {
  const rows = parseOdot([item('23735'), item('20714', 'Project Completed'), item('21756')])
  expect(rows).toHaveLength(1)
  expect(composeOdot(rows, [])[0]).toMatchObject({ title: 'US 97: Romaine Village Way to Lava Butte', step: 1, budget: 8_200_000, facts: [['Cost', 'Estimated cost: $8.2 million'], ['Schedule', 'Design: 2026; Construction: Spring 2028']] })
})
it('adds ODOT’s link to a project the city also lists instead of a second pin', () => {
  const city = { id: 'city-1TABB', links: [] } as unknown as Project
  expect(composeOdot(parseOdot([item('20378')]), [city])).toEqual([])
  expect(city.links).toHaveLength(1)
  expect(composeOdot(parseOdot([item('20378')]), [])).toHaveLength(1)
})
it('names county roads plainly', () => {
  expect(composeRoads([road])[0]).toMatchObject({ title: 'Ward Rd repaving', agency: 'Deschutes County', budget: 1_700_000, facts: [['Stretch', 'Stevens Rd to Gosney Rd'], ['Cost', '$1,700,000'], ['Planned for', '2027']] })
})
it('drops county road work that is finished or long past', () => {
  const open = (r: Partial<typeof road>, finished: string[] = [], status?: string) => openRoads([{ ...road, ...r }], finished, status ? [{ name: 'WARD RD', status, date: '8/5/2027' }] : [], 2027)
  expect(open({})).toHaveLength(1)
  expect(open({}, [], 'PLANNED')).toHaveLength(1)
  expect(open({}, [], 'COMPLETE')).toEqual([])
  expect(open({}, [road.name])).toEqual([])
  expect(open({ name: 'TUMALO RD', year: '2025' })).toEqual([])
  // Wider work goes on after the paving.
  expect(open({ type: 'TRANSPORTATION SYSTEM' }, [], 'COMPLETE')[0]).toMatchObject({ paved: '8/5/2027' })
})
it('drops a hand-copied parks plan once the district has its own page for it', () => {
  expect(composeParkPlans([])).toHaveLength(PARK_PLANS.length)
  expect(composeParkPlans(['Stover Park Renovation']).some((p) => p.title.startsWith('Stover'))).toBe(false)
  expect(new Set(PARK_PLANS.map((p) => p.slug)).size).toBe(PARK_PLANS.length)
})
it('does not drop a plan because of a page that is already live today', () => {
  const live = ['Pine Nursery Park Phase 5', 'North Shevlin Park Trail Development', 'Discovery West', 'Deschutes River Trail – Riverfront Street', 'Deschutes River Trail South Study', 'North Unit Canal Trail Project']
  expect(composeParkPlans(live)).toHaveLength(PARK_PLANS.length)
})
