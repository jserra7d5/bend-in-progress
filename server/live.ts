import { createApp, State } from './app.ts'
import { allCells, cells, composeAll } from './data.ts'
import * as growth from './growth.ts'

/** The running app and its data, shared by the local server and the Vercel function. */
const state = new State()
const rebuild = () => state.setProjects(composeAll(), new Date().toISOString())

const setPlans = () => state.setAreas('plans', growth.masterPlans(cells.planAreas.rows, cells.planApplications.rows))

/** What to rebuild when one of these lands. Every other source feeds the project list. */
const publish: Record<string, () => void> = {
  addresses: () => state.setAddresses(cells.addresses.rows),
  lots: () => state.setLots(cells.lots.rows),
  zoning: () => state.setZoning(cells.zoning.rows),
  streets: () => state.setStreets(cells.streets.rows),
  'city-limits': () => state.setAreas('city-limits', growth.boundary('City limits', cells.cityLimits.rows)),
  ugb: () => state.setAreas('ugb', growth.boundary('Urban growth boundary', cells.ugb.rows)),
  'expansion-areas': () => state.setAreas('expansion', growth.expansionAreas(cells.expansion.rows)),
  'considered-sites': () => state.setAreas('considered', growth.consideredSites(cells.considered.rows)),
  'master-plans': setPlans,
  'master-plan-applications': setPlans,
  districts: () => { state.setDistricts(cells.districts.rows); rebuild() },
}

export async function load(): Promise<void> {
  await Promise.all(allCells.map((c) => c.load()))
  for (const id in publish) publish[id]!()
  rebuild()
}

export async function refreshStale(): Promise<void> {
  const changed = await Promise.all(allCells.filter((c) => c.stale).map(async (cell) => {
    const ok = await cell.refresh()
    // Publish each source as it lands instead of waiting for the slowest one.
    if (ok) (publish[cell.source.id] ?? rebuild)()
    return ok
  }))
  if (changed.length) console.log(`refreshed ${changed.filter(Boolean).length}/${changed.length} sources; ${state.projects.length} projects`)
}

export const app = createApp(state, () => allCells.map((c) => c.status()))
export const projectCount = (): number => state.projects.length
