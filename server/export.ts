import type { FeatureCollection } from 'geojson'
import { STAGES, stageOf } from '../shared/filter.ts'
import type { Project } from '../shared/types.ts'

const COLUMNS: [string, (p: Project) => string | number | undefined][] = [
  ['id', (p) => p.id], ['title', (p) => p.title], ['category', (p) => p.category], ['type', (p) => p.kind],
  ['stage', (p) => STAGES[stageOf(p)]], ['agency_status', (p) => p.status], ['value_usd', (p) => p.budget], ['homes', (p) => p.units], ['sq_ft', (p) => p.sqft],
  ['filed_or_started', (p) => p.start], ['expected_finish', (p) => p.finish], ['address', (p) => p.address], ['tax_lots', (p) => p.taxlots?.join('; ')],
  ['district', (p) => p.district], ['agency', (p) => p.agency], ['filing_numbers', (p) => p.filings?.map((f) => f.number).join('; ')],
  ['updated', (p) => p.updated], ['link', (p) => p.links[0]?.url], ['longitude', (p) => p.point[0]], ['latitude', (p) => p.point[1]],
]

export function csvCell(v: string | number | undefined): string {
  if (v === undefined) return ''
  if (typeof v === 'number') return String(v)
  // Titles are typed by applicants. Stop a spreadsheet from running one as a formula.
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export const toCsv = (projects: Project[]): string =>
  `\uFEFF${[COLUMNS.map(([name]) => name), ...projects.map((p) => COLUMNS.map(([, get]) => csvCell(get(p))))].map((r) => r.join(',')).join('\r\n')}\r\n`

export const toFeatures = (projects: Project[], shapes: boolean): FeatureCollection => ({
  type: 'FeatureCollection',
  features: projects.map((p) => ({
    type: 'Feature', id: p.id, geometry: (shapes && p.shape) || { type: 'Point', coordinates: p.point },
    properties: Object.fromEntries(COLUMNS.map(([name, get]) => [name, get(p) ?? null])),
  })),
})
