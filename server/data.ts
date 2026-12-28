import type { Project } from '../shared/types.ts'
import { compose } from './compose.ts'
import * as city from './sources/city.ts'
import * as growth from './sources/growth.ts'
import { parks } from './sources/parks.ts'
import * as state from './sources/state.ts'
import { Cell } from './store.ts'

export const cells = {
  planning: new Cell(city.planning), permits: new Cell(city.permits), publicLots: new Cell(city.publicLots),
  schoolSites: new Cell(city.schoolSites), districts: new Cell(city.districts), capital: new Cell(city.capitalProjects), bond: new Cell(city.bondProjects),
  cityPages: new Cell(city.cityPages), closures: new Cell(city.closures), parks: new Cell(parks),
  cameras: new Cell(state.cameras), highway: new Cell(state.highwayWork), addresses: new Cell(city.addresses),
  lots: new Cell(city.lots), zoning: new Cell(city.zoning), streets: new Cell(city.streets),
  cityLimits: new Cell(growth.cityLimits), ugb: new Cell(growth.ugb), expansion: new Cell(growth.expansionAreas), considered: new Cell(growth.consideredSites),
  planAreas: new Cell(growth.planAreas), planApplications: new Cell(growth.planApplications),
}

export const allCells = Object.values(cells) as Cell<unknown>[]

export function composeAll(): Project[] {
  const c = cells
  return compose({
    planning: c.planning.rows, permits: c.permits.rows, publicLots: c.publicLots.rows, schoolSites: c.schoolSites.rows, districts: c.districts.rows,
    capital: c.capital.rows, bond: c.bond.rows, cityPages: c.cityPages.rows, closures: c.closures.rows,
    parks: c.parks.rows, cameras: c.cameras.rows, highway: c.highway.rows,
    planAreas: c.planAreas.rows, planApplications: c.planApplications.rows,
  })
}
