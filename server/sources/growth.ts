import type { Geometry } from 'geojson'
import { CITY, COUNTY, datasetPage, queryAll, type Row } from '../lib/arcgis.ts'
import { isoDay } from '../lib/text.ts'
import { scrubTitle } from '../privacy.ts'
import { defineSource } from './source.ts'

const DAILY = 24 * 60, WEEKLY = DAILY * 7

export interface BoundaryRow { acres: number; shape: Geometry }

const bendBoundary = (id: string, label: string, service: string, item: string) => defineSource<BoundaryRow>({
  id, label, url: datasetPage(item), ttlMinutes: WEEKLY,
  async fetch() {
    const rows = await queryAll<{ ACRES: number }>(`${COUNTY}/${service}/FeatureServer/0`, { where: `CITY='BEND'`, fields: ['ACRES'], geometry: 'shape' })
    return rows.flatMap(({ a, shape }) => (shape ? [{ acres: a.ACRES, shape }] : []))
  },
})
export const cityLimits = bendBoundary('city-limits', 'Bend city limits (Deschutes County)', 'City_Limits', '2fdf95da64f5488fa4967bda795a45db')
export const ugb = bendBoundary('ugb', 'Bend urban growth boundary (Deschutes County)', 'Urban_Growth_Boundary', '220fd14eb0564163a349aecb7770205d')

export interface ExpansionRow { name: string; acres: number; plan: string | null; effective?: string; ordinance: string | null; shape: Geometry }

export const expansionAreas = defineSource<ExpansionRow>({
  id: 'expansion-areas', label: 'City of Bend UGB expansion areas', url: datasetPage('6b476dbcc7504e95a0208dbb6eb7ae60'), ttlMinutes: WEEKLY,
  async fetch() {
    const rows = await queryAll<{ NAME: string | null; ACRES: number; PLAN_TYPE: string | null; EFFECTIVE_DATE: number | null; ORDINANCE: string | null }>(`${CITY}/UGB_Expansion_Areas1/FeatureServer/0`, {
      where: `STATUS='Active'`, fields: ['NAME', 'ACRES', 'PLAN_TYPE', 'EFFECTIVE_DATE', 'ORDINANCE'], geometry: 'shape',
    })
    return rows.flatMap(({ a, shape }) => (a.NAME && shape ? [{ name: a.NAME, acres: a.ACRES, plan: a.PLAN_TYPE, effective: isoDay(a.EFFECTIVE_DATE), ordinance: a.ORDINANCE, shape }] : []))
  },
})

export interface PlanAreaRow { name: string; subarea: string | null; acres: number; adopted: string | null; shape: Geometry }

export const planAreas = defineSource<PlanAreaRow>({
  id: 'master-plans', label: 'City of Bend special planned districts (master plans)', url: datasetPage('2747c03f02e9480496fe566a1b51fa1a'), ttlMinutes: DAILY,
  async fetch() {
    const rows = await queryAll<{ NAME: string; SUBAREA: string | null; Acres: number; ADOPTION: string | null }>(`${CITY}/Special_Planned_Districts/FeatureServer/0`, {
      // Discovery West is a master plan whose record leaves the words out.
      where: `NAME LIKE '%Master Plan%' OR NAME = 'Discovery West'`, fields: ['NAME', 'SUBAREA', 'Acres', 'ADOPTION'], geometry: 'shape',
    })
    return rows.flatMap(({ a, shape }) => (shape ? [{ name: a.NAME, subarea: a.SUBAREA, acres: a.Acres, adopted: a.ADOPTION, shape }] : []))
  },
})

export interface ApplicationRow { number: string; title: string | null; status: string; filed?: string; acres: number; shape: Geometry }

const APPLICATION = ['ApplicationNumber', 'ApplicationDescription', 'ApplicationTypeDesc', 'AppStatusDesc', 'ApplicationDate', 'Shape__Area']
interface ApplicationAttrs { ApplicationNumber: string; ApplicationDescription: string | null; ApplicationTypeDesc: string | null; AppStatusDesc: string | null; ApplicationDate: number | null; Shape__Area: number }
const toApplication = ({ a, shape }: Row<ApplicationAttrs>): ApplicationRow[] => (shape ? [{
  number: a.ApplicationNumber, title: scrubTitle(a.ApplicationDescription?.trim() ?? null, a.ApplicationTypeDesc ?? ''), status: a.AppStatusDesc ?? 'Active',
  // The city keeps this layer in feet.
  filed: isoDay(a.ApplicationDate), acres: a.Shape__Area / 43_560, shape,
}] : [])

/** Master plans still under review; adopted ones move to the layer above. */
export const planApplications = defineSource<ApplicationRow>({
  id: 'master-plan-applications', label: 'City of Bend master plan applications', url: datasetPage('9b488ecb42fe4d869dce12482ca864cd'), ttlMinutes: 60,
  async fetch() {
    const rows = await queryAll<ApplicationAttrs>(`${CITY}/Planning/FeatureServer/0`, { where: `ApplicationTypeDesc='Major Master Plan' AND OverallStatus='A'`, fields: APPLICATION, geometry: 'shape' })
    return rows.flatMap(toApplication)
  },
})

/** The two sites offered to the city in 2024 under SB 1537, plus any boundary expansion now under review. */
export const consideredSites = defineSource<ApplicationRow>({
  id: 'considered-sites', label: 'Sites considered for UGB expansion', url: 'https://bendoregon.gov/departments/community-development/growth-management/previous-projects/one-time-urban-growth-boundary-expansion-senate-bill-1537/', ttlMinutes: DAILY,
  async fetch() {
    const rows = await queryAll<ApplicationAttrs>(`${CITY}/Planning/FeatureServer/0`, {
      where: `ApplicationNumber IN ('PLCITY20240560','PLCITY20240575') OR (ApplicationTypeDesc='UGB Expansion' AND OverallStatus='A')`, fields: APPLICATION, geometry: 'shape',
    })
    return rows.flatMap(toApplication)
  },
})
