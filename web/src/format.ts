import type { Project } from '../../shared/types.ts'

export function money(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')} million`
  return `$${Math.round(n).toLocaleString('en-US')}`
}

export const RADII: [miles: number, label: string][] = [[500 / 5280, '500 ft'], [0.25, '¼ mile'], [0.5, '½ mile'], [1, '1 mile']]
export const radiusLabel = (r: number): string => RADII.find(([m]) => m === r)?.[1] ?? miles(r)

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** ISO dates become "Mar 2027"; agencies' own wording ("Summer 2027") passes through. */
export function when(d: string, withDay = false): string {
  if (!ISO.test(d)) return d
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', ...(withDay && { day: 'numeric' }), timeZone: 'UTC' })
}

/** Some city records keep a target date long after it has passed. Don't repeat those. */
export function futureFinish(p: Project, today = new Date()): string | undefined {
  if (!p.finish || /^tbd$/i.test(p.finish)) return undefined
  if (ISO.test(p.finish) && p.finish < today.toISOString().slice(0, 10)) return undefined
  return p.finish
}

export const miles = (m: number): string => (m < 0.095 ? `${Math.round((m * 5280) / 50) * 50 || 50} ft` : `${m.toFixed(m < 1 ? 2 : 1).replace(/0$/, '')} mi`)

export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (min < 2) return 'just now'
  if (min < 90) return `${min} minutes ago`
  if (min < 60 * 36) return `${Math.round(min / 60)} hours ago`
  return `${Math.round(min / 1440)} days ago`
}
