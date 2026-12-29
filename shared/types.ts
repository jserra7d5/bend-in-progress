import type { Geometry } from 'geojson'

/** The four things the request asked for come first; the rest are extras. */
export const CATEGORIES = [
  'development', 'transportation', 'parks', 'schools', 'plans',
  'closures', 'utilities', 'permits', 'cameras',
] as const
export type Category = (typeof CATEGORIES)[number]

export type LngLat = [number, number]

export interface Link { label: string; url: string }

/** One government filing attached to a project (planning application or building permit). */
export interface Filing {
  number: string
  type: string
  status: string
  filed?: string
  url: string
}

/** Something that happened to a project on a date. */
export interface Activity { date: string; text: string }

export interface Project {
  id: string
  category: Category
  title: string
  /** Short plain-language type, e.g. "Road project" or "New commercial building". */
  kind: string
  summary?: string
  /** What this type of application means, for people who don't speak planning. */
  explainer?: string
  address?: string
  taxlots?: string[]
  /** City neighborhood district; absent outside the city. */
  district?: string
  point: LngLat
  shape?: Geometry
  /** The owning agency's own stage names, and how far along this one is. */
  steps?: string[]
  step?: number
  /** The agency's status wording, verbatim or lightly cleaned. */
  status?: string
  start?: string
  finish?: string
  budget?: number
  units?: number
  sqft?: number
  percentComplete?: number
  /** Figures that only this kind of project has, already worded. Shown first. */
  facts?: [label: string, value: string][]
  /** Second line of the name written on the map. Only master plans have their names there. */
  label?: string
  image?: string
  contact?: { name?: string; phone?: string; email?: string }
  filings?: Filing[]
  /** Newest first. Only for projects with city filings. */
  activity?: Activity[]
  /** The first link is the primary "more information" link. */
  links: Link[]
  agency: string
  updated?: string
}

export interface Snapshot { generatedAt: string; projects: Project[] }

export interface SearchHit {
  type: 'address' | 'taxlot' | 'intersection' | 'project'
  label: string
  detail?: string
  point?: LngLat
  taxlot?: string
  projectId?: string
}

export interface Parcel {
  taxlot: string
  shape: Geometry
  acres?: number
  zoning?: string
  zoningLabel?: string
  subdivision?: string
  dialUrl: string
}

/** What people read about a growth area. Travels as the properties of its outline. */
export interface AreaInfo {
  id: string
  name: string
  /** Second line of the map label. */
  label?: string
  status: string
  text: string
  facts: [label: string, value: string][]
  links: Link[]
}

export interface SourceStatus {
  id: string
  label: string
  url: string
  rows: number
  fetchedAt: string | null
  origin: 'live' | 'cache' | 'seed' | 'none'
  error: string | null
}
