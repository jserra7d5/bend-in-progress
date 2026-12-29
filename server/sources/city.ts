import type { Geometry } from 'geojson'
import type { LngLat } from '../../shared/types.ts'
import { CITY, datasetPage, monthsAgo, queryAll } from '../lib/arcgis.ts'
import { getJson } from '../lib/http.ts'
import { decodeEntities, isoDay, isTaxlot, titleCase } from '../lib/text.ts'
import { isHome, scrubBusinessText, scrubHomeText, scrubTitle } from '../privacy.ts'
import { defineSource } from './source.ts'


export interface PlanningRow {
  group: number; number: string; title: string | null; type: string; status: string
  review: string | null; units: number | null; address: string | null; taxlot: string | null
  filed?: string; decided?: string; point: LngLat
}

export const planning = defineSource<PlanningRow>({
  id: 'planning', label: 'City of Bend planning applications', url: datasetPage('9b488ecb42fe4d869dce12482ca864cd'), ttlMinutes: 30,
  async fetch() {
    const rows = await queryAll<{
      GNMasterProjectID: number; ApplicationNumber: string; ApplicationDescription: string | null
      ApplicationTypeDesc: string | null; AppStatusDesc: string | null; AppReviewDesc: string | null
      Units: number | null; Address: string | null; TAXLOT: string | null; ApplicationDate: number | null; DecisionDate: number | null
    }>(`${CITY}/Planning/FeatureServer/0`, {
      where: `OverallStatus='A' OR (AppStatusDesc='Approved - Monitoring Conditions' AND ApplicationDate > ${monthsAgo(24)})`,
      fields: ['GNMasterProjectID', 'ApplicationNumber', 'ApplicationDescription', 'ApplicationTypeDesc', 'AppStatusDesc', 'AppReviewDesc', 'Units', 'Address', 'TAXLOT', 'ApplicationDate', 'DecisionDate'],
      geometry: 'centroid',
    })
    return rows.flatMap(({ a, point }) => point && a.ApplicationNumber ? [{
      group: a.GNMasterProjectID, number: a.ApplicationNumber, title: scrubTitle(a.ApplicationDescription, a.ApplicationTypeDesc ?? ''),
      type: a.ApplicationTypeDesc ?? 'Planning application', status: a.AppStatusDesc ?? 'Active',
      review: a.AppReviewDesc, units: a.Units, address: a.Address, taxlot: a.TAXLOT,
      filed: isoDay(a.ApplicationDate), decided: isoDay(a.DecisionDate), point,
    }] : [])
  },
})

/** Applications the city has approved, including closed ones, so a project can say what was approved before. */
export type ApprovalRow = Pick<PlanningRow, 'group' | 'number' | 'title' | 'type' | 'status' | 'filed' | 'decided'>

export const approvals = defineSource<ApprovalRow>({
  id: 'approvals', label: 'City of Bend planning decisions since 2021', url: datasetPage('9b488ecb42fe4d869dce12482ca864cd'), ttlMinutes: 24 * 60,
  async fetch() {
    const rows = await queryAll<{
      GNMasterProjectID: number; ApplicationNumber: string; ApplicationDescription: string | null; ApplicationTypeDesc: string | null
      AppStatusDesc: string; ApplicationDate: number | null; DecisionDate: number | null
    }>(`${CITY}/Planning/FeatureServer/0`, {
      where: `AppStatusDesc LIKE 'Approved%' AND DecisionDate >= DATE '2021-01-01'`,
      fields: ['GNMasterProjectID', 'ApplicationNumber', 'ApplicationDescription', 'ApplicationTypeDesc', 'AppStatusDesc', 'ApplicationDate', 'DecisionDate'], geometry: 'none',
    })
    return rows.map(({ a }) => ({
      group: a.GNMasterProjectID, number: a.ApplicationNumber, title: scrubTitle(a.ApplicationDescription, a.ApplicationTypeDesc ?? ''),
      type: a.ApplicationTypeDesc ?? 'Planning application', status: a.AppStatusDesc, filed: isoDay(a.ApplicationDate), decided: isoDay(a.DecisionDate),
    }))
  },
})

export type PublicOwner = 'schools' | 'parks'

/** We only keep whether a public body owns the lot. Private owners' names are dropped at the door. */
export function classifyOwner(owner: string | null | undefined): PublicOwner | undefined {
  if (!owner) return undefined
  if (/SCHOOL DIST|SCHOOLS\b|COMMUNITY COLLEGE|OREGON STATE UNIV/i.test(owner)) return 'schools'
  if (/PARKS?\s*(AND|&)\s*REC/i.test(owner)) return 'parks'
  return undefined
}

export interface PermitRow {
  group: number; number: string; text: string | null; type: string; status: string
  use: string | null; value: number | null; units: number | null; sqft: number | null
  address: string | null; taxlot: string | null; owner?: PublicOwner; filed?: string; issued?: string; point: LngLat
}

export const permits = defineSource<PermitRow>({
  id: 'permits', label: 'City of Bend building permits', url: datasetPage('e51d9803e6f14344b616009fc14c2179'), ttlMinutes: 30,
  async fetch() {
    const rows = await queryAll<{
      GNMasterProjectID: number; ApplicationNumber: string; ApplicationDescription: string | null
      TypeDesc: string | null; StatusDesc: string | null; UseDesc: string | null; ProjectValuation: number | null
      Units: number | null; SQFT: number | null; Address: string | null; TAXLOT: string | null; Owner: string | null
      ApplicationDate: number | null; IssueDate: number | null
    }>(`${CITY}/Permit_Applications_Point/FeatureServer/0`, {
      where: `OverallStatus='A'`,
      fields: ['GNMasterProjectID', 'ApplicationNumber', 'ApplicationDescription', 'TypeDesc', 'StatusDesc', 'UseDesc', 'ProjectValuation', 'Units', 'SQFT', 'Address', 'TAXLOT', 'Owner', 'ApplicationDate', 'IssueDate'],
      geometry: 'point',
    })
    return rows.flatMap(({ a, point }) => point && a.ApplicationNumber ? [{
      group: a.GNMasterProjectID, number: a.ApplicationNumber, text: isHome(a.UseDesc) ? scrubHomeText(a.ApplicationDescription, a.Address) : scrubBusinessText(a.ApplicationDescription),
      type: a.TypeDesc ?? 'Building permit', status: a.StatusDesc ?? 'Active', use: a.UseDesc,
      value: a.ProjectValuation, units: a.Units, sqft: a.SQFT, address: a.Address, taxlot: a.TAXLOT,
      owner: classifyOwner(a.Owner), filed: isoDay(a.ApplicationDate), issued: isoDay(a.IssueDate), point,
    }] : [])
  },
})

export interface PublicLot { taxlot: string; owner: PublicOwner }

export const publicLots = defineSource<PublicLot>({
  id: 'public-lots', label: 'Land owned by schools and parks', url: datasetPage('7dc2daa8bad04845bd76e07db368ad54'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ TAXLOT: string; OWNER: string }>(`${CITY}/Bend_Land_Information_System/FeatureServer/0`, {
      where: `OWNER LIKE '%SCHOOL%' OR OWNER LIKE '%COMMUNITY COLLEGE%' OR OWNER LIKE '%OREGON STATE UNIV%' OR OWNER LIKE '%PARK%REC%'`,
      fields: ['TAXLOT', 'OWNER'], geometry: 'none',
    })
    return rows.flatMap(({ a }) => {
      const owner = classifyOwner(a.OWNER)
      return owner ? [{ taxlot: a.TAXLOT, owner }] : []
    })
  },
})

export interface SchoolSite { name: string; shape: Geometry }

export const schoolSites = defineSource<SchoolSite>({
  id: 'school-sites', label: 'School sites', url: datasetPage('f002a53d0a42434091a5bfc472d715da'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ NAME: string | null }>(`${CITY}/SchoolLots/FeatureServer/0`, { where: '1=1', fields: ['NAME'], geometry: 'shape' })
    return rows.flatMap(({ a, shape }) => (a.NAME && shape ? [{ name: a.NAME, shape }] : []))
  },
})

export interface District { name: string; shape: Geometry }

export const districts = defineSource<District>({
  id: 'districts', label: 'City of Bend neighborhood districts', url: datasetPage('982ad27eaece40a797eb0971374fbc4e'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ NAME: string | null }>(`${CITY}/Neighborhood_Districts/FeatureServer/0`, { where: '1=1', fields: ['NAME'], geometry: 'shape' })
    return rows.flatMap(({ a, shape }) => (a.NAME && shape ? [{ name: a.NAME, shape }] : []))
  },
})

export interface CapitalRow {
  code: string; name: string; type: string | null; phase: string | null; status: string | null
  text: string | null; page: string | null; start?: string; finish?: string
  contact: { name?: string; phone?: string; email?: string }; shape: Geometry
}

export const capitalProjects = defineSource<CapitalRow>({
  id: 'capital', label: 'City of Bend infrastructure projects', url: 'https://bendoregon.gov/city-projects', ttlMinutes: 60,
  async fetch() {
    const rows = await queryAll<{
      projid: string; projname: string; projtype: string | null; projphase: string | null; projstatus: string | null
      projdesc: string | null; docpath: string | null; planstart: number | null; planend: number | null
      pocname: string | null; pocphone: string | null; pocemail: string | null
    }>(`${CITY}/InfrastructureProjects_Public/FeatureServer/25`, {
      where: '1=1', geometry: 'shape',
      fields: ['projid', 'projname', 'projtype', 'projphase', 'projstatus', 'projdesc', 'docpath', 'planstart', 'planend', 'pocname', 'pocphone', 'pocemail'],
    })
    return rows.flatMap(({ a, shape }) => shape && a.projname ? [{
      code: a.projid, name: a.projname.trim(), type: a.projtype, phase: a.projphase, status: a.projstatus,
      text: a.projdesc, page: a.docpath, start: isoDay(a.planstart), finish: isoDay(a.planend),
      contact: { name: a.pocname ?? undefined, phone: a.pocphone ?? undefined, email: a.pocemail ?? undefined }, shape,
    }] : [])
  },
})

export interface BondRow {
  code: string | null; name: string; status: string; text: string | null; page: string | null
  budget: number | null; percent: number | null; start?: string; finish?: string; updated: string | null; shape: Geometry
}

const season = (s: string | null, y: number | null): string | undefined => (y ? [s, y].filter(Boolean).join(' ') : undefined)

export const bondProjects = defineSource<BondRow>({
  id: 'bond', label: 'Transportation bond dashboard', url: 'https://bendoregon.gov/city-projects', ttlMinutes: 60,
  async fetch() {
    const rows = await queryAll<{
      Title: string; Project_ID: string | null; Status: string | null; Description: string | null; Project_Website: string | null
      Project_Budget: number | null; Project_Percent_Complete: number | null; Last_Updated: string | null
      Target_Start_Season: string | null; Target_Start_Year: number | null; Target_Completion_Season: string | null; Target_Completion_Year: number | null
    }>(`${CITY}/GOBondDashboard_Lines/FeatureServer/0`, {
      where: '1=1', geometry: 'shape',
      fields: ['Title', 'Project_ID', 'Status', 'Description', 'Project_Website', 'Project_Budget', 'Project_Percent_Complete', 'Last_Updated', 'Target_Start_Season', 'Target_Start_Year', 'Target_Completion_Season', 'Target_Completion_Year'],
    })
    return rows.flatMap(({ a, shape }) => shape && a.Title ? [{
      code: a.Project_ID, name: a.Title.trim(), status: a.Status ?? '', text: a.Description, page: a.Project_Website,
      budget: a.Project_Budget, percent: a.Project_Percent_Complete, updated: a.Last_Updated,
      start: season(a.Target_Start_Season, a.Target_Start_Year), finish: season(a.Target_Completion_Season, a.Target_Completion_Year), shape,
    }] : [])
  },
})

export interface CityPage { slug: string; title: string; url: string; updated: string; completed: boolean }

export const cityPages = defineSource<CityPage>({
  id: 'city-pages', label: 'City of Bend project web pages', url: 'https://bendoregon.gov/city-projects', ttlMinutes: 60,
  async fetch() {
    const pages = await getJson<{ slug: string; link: string; modified: string; title: { rendered: string } }[]>(
      'https://bendoregon.gov/wp-json/wp/v2/project?per_page=100&_fields=slug,link,modified,title')
    return pages.map((p) => ({
      slug: p.slug, title: decodeEntities(p.title.rendered), url: p.link, updated: p.modified.slice(0, 10),
      completed: /recently-completed|complete$/i.test(p.link.replace(/\/$/, '')) || /COMPLETE$/.test(p.title.rendered),
    }))
  },
})

export interface ClosureRow {
  id: number; street: string | null; name: string | null; full: boolean; text: string | null; start?: string; finish?: string; shape: Geometry
}

export const closures = defineSource<ClosureRow>({
  id: 'closures', label: 'City of Bend road closures', url: 'https://bendoregon.gov/traffic', ttlMinutes: 10,
  async fetch() {
    const rows = await queryAll<{
      OBJECTID: number; street: string | null; description: string | null; type: string | null; FULLDESCRIPTION: string | null; starttime: number | null; endtime: number | null
    }>(`${CITY}/RoadClosure/FeatureServer/0`, {
      where: `endtime > CURRENT_TIMESTAMP AND PUBLIC_VISIBLE='Yes'`, geometry: 'shape',
      fields: ['OBJECTID', 'street', 'description', 'type', 'FULLDESCRIPTION', 'starttime', 'endtime'],
    })
    return rows.flatMap(({ a, shape }) => shape ? [{
      id: a.OBJECTID, street: a.street, name: a.description, full: a.type === 'ROAD_CLOSED',
      text: a.FULLDESCRIPTION, start: isoDay(a.starttime), finish: isoDay(a.endtime), shape,
    }] : [])
  },
})

/** [address, taxlot, lng, lat] — kept as tuples because there are 65,000 of them. */
export type AddressRow = [address: string, taxlot: string, lng: number, lat: number]

export const addresses = defineSource<AddressRow>({
  id: 'addresses', label: 'City of Bend address points', url: datasetPage('bb7edfaa9c25400aad9ad072829ce9d9'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ fulladdr: string | null; taxlot: string | null }>(`${CITY}/Site_Address_Points/FeatureServer/0`, {
      where: `status='Current'`, fields: ['fulladdr', 'taxlot'], geometry: 'point',
    })
    const seen = new Set<string>()
    return rows.flatMap(({ a, point }): AddressRow[] => {
      if (!a.fulladdr || !point || seen.has(a.fulladdr)) return []
      seen.add(a.fulladdr)
      return [[a.fulladdr, a.taxlot ?? '', ...point]]
    })
  },
})

export interface LotRow { lot: string; acres?: number; shape: Geometry }

export const lots = defineSource<LotRow>({
  id: 'lots', label: 'City of Bend tax lots', url: datasetPage('75c3204854ea47b0addc897655185191'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ ParcelNo: string | null; AreaSQFT: number | null }>(`${CITY}/CVW/FeatureServer/3`, {
      // Lots are small, so keep corners to within about 8 inches.
      where: '1=1', fields: ['ParcelNo', 'AreaSQFT'], geometry: 'shape', extra: { maxAllowableOffset: '0.000002' },
    })
    return rows.flatMap(({ a, shape }) => a.ParcelNo && isTaxlot(a.ParcelNo) && shape
      ? [{ lot: a.ParcelNo, acres: a.AreaSQFT ? Math.round((a.AreaSQFT / 43_560) * 1000) / 1000 : undefined, shape }] : [])
  },
})

export interface ZoneRow { zone: string; shape: Geometry }

export const zoning = defineSource<ZoneRow>({
  id: 'zoning', label: 'City of Bend zoning', url: datasetPage('90f0e9717185404581b2c1c865c13f03'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ ZONE: string | null }>(`${CITY}/Zoning/FeatureServer/0`, { where: '1=1', fields: ['ZONE'], geometry: 'shape' })
    return rows.flatMap(({ a, shape }) => (a.ZONE && shape ? [{ zone: a.ZONE, shape }] : []))
  },
})

export interface StreetRow { name: string; main: boolean; shape: Geometry }

export const streets = defineSource<StreetRow>({
  id: 'streets', label: 'City of Bend street names', url: datasetPage('c303eb99c9a242149b95d5055589e251'), ttlMinutes: 24 * 60 * 7,
  async fetch() {
    const rows = await queryAll<{ fullname: string | null; roadclass: string | null }>(`${CITY}/Road_Centerlines/FeatureServer/0`, {
      where: `status='Current'`, fields: ['fullname', 'roadclass'], geometry: 'shape',
    })
    return rows.flatMap(({ a, shape }) => (a.fullname?.trim() && shape
      ? [{ name: titleCase(a.fullname.trim()), main: !/local|alley|private|service/i.test(a.roadclass ?? 'local'), shape }] : []))
  },
})
