import type { Link, Project } from '../shared/types.ts'
import { clip, titleCase } from './lib/text.ts'
import { PARK_PLANS } from './parks-plan.ts'
import { ROAD_PLAN, roadPlanUrl } from './road-plan.ts'
import type { RoadRow } from './sources/county.ts'
import type { OdotRow } from './sources/state.ts'

/** Projects that the parks district, the county and ODOT have planned. Pure, like the rest of `compose`. */

export const PARK_STEPS = ['Planning', 'Design', 'Permitting', 'Construction', 'Open']
export const ROAD_STEPS = ['Planning', 'Design', 'Construction', 'Finished']

/** "$8.2 million" and "$10,240,000.00" -> dollars. */
export function dollars(text: string | undefined): number | undefined {
  const m = text?.match(/\$?\s*(\d[\d.,]*)\s*(million)?/i)
  const n = m ? Number(m[1]!.replace(/,/g, '').replace(/\.$/, '')) * (m[2] ? 1e6 : 1) : NaN
  return n > 0 ? Math.round(n) : undefined
}
const usd = (n: number): string => `$${n.toLocaleString('en-US')}`
type Fact = [string, string]
const fact = (label: string, value: string | undefined): Fact[] => (value ? [[label, value]] : [])

/** Planned parks projects, minus any that the district now has a project page for. */
export const composeParkPlans = (pageTitles: string[]): Project[] =>
  PARK_PLANS.filter((p) => !pageTitles.some((t) => p.replacedBy.test(t))).map((p) => ({
    id: `parkplan-${p.slug}`, category: 'parks', title: p.title, kind: p.kind, point: p.point,
    summary: `${p.text}${p.approximate ? ' The pin shows the area, not an exact spot.' : ''}`,
    ...(p.underWay ? { status: 'Under way in the plan' } : { steps: PARK_STEPS, step: 0, status: 'Planning' }),
    finish: p.finish, budget: p.budget,
    facts: [...fact('Set aside in the plan', p.budget === undefined ? undefined : usd(p.budget)), ...fact('Planned start', p.start), ...fact('Planned finish', p.finish), ...(!p.start && !p.finish ? fact('Dates', 'None given') : [])],
    agency: 'Bend Park & Recreation District', links: [p.link],
  }))

const ODOT_STEP: Record<string, number> = { 'Planning Phase': 0, 'Design Phase': 1, 'Construction Phase': 2 }
const odotLink = (r: OdotRow): Link => ({ label: 'Read more on the ODOT website', url: `https://www.oregon.gov/odot/projects/pages/project-details.aspx?project=${encodeURIComponent(r.number)}` })

/** Some projects are on both the city's and ODOT's lists. Those keep the city's pin and gain ODOT's link. */
export function composeOdot(rows: OdotRow[], cityProjects: Project[]): Project[] {
  return rows.flatMap((r): Project[] => {
    const same = r.cityCode && cityProjects.find((p) => p.id === `city-${r.cityCode}`)
    if (same) { same.links.push({ ...odotLink(r), label: 'ODOT’s page on this project' }); return [] }
    const step = ODOT_STEP[r.phase]
    return [{
      id: `odotproject-${r.number}`, category: 'transportation', title: r.title, kind: step === 0 ? 'State highway study or plan' : 'State highway project', point: r.point,
      summary: r.text ? clip(r.text, 600) : undefined, steps: step === undefined ? undefined : ROAD_STEPS, step, status: r.phase, budget: dollars(r.cost),
      facts: [...fact('Cost', r.cost && clip(r.cost, 220)), ...fact('Schedule', r.schedule && clip(r.schedule, 260))],
      agency: 'Oregon Department of Transportation', updated: r.updated, links: [odotLink(r)],
    }]
  })
}

const COUNTY_MAP: Link = { label: 'Deschutes County’s map of road projects', url: 'https://experience.arcgis.com/experience/b1012a0072794c8d85031d0df871088c' }

/** "WARD RD: STEVENS RD TO GOSNEY RD" -> the road, and the stretch of it. */
export function composeRoads(rows: RoadRow[]): Project[] {
  return rows.map((r) => {
    const [road = '', stretch] = titleCase(r.name).replace(/\bUs ?(\d+)/g, 'US $1').split(/:\s*/)
    const plan = ROAD_PLAN[r.name], repaving = /pavement/i.test(r.type), bridge = /bridge/i.test(r.type), step = r.paved ? 2 : 0
    return {
      id: `countyroad-${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}`, category: 'transportation',
      title: repaving ? `${road} repaving` : bridge ? road.replace(/ (Bridge)\b/, ' bridge') : `${road} improvements`, kind: repaving ? 'County repaving' : bridge ? 'County bridge project' : 'County road project',
      summary: [plan?.text, r.paved && 'The county’s paving list shows the new pavement is finished, but the project is still on its map.'].filter(Boolean).join(' ') || undefined,
      point: r.point, shape: r.shape, steps: ROAD_STEPS, step, status: ROAD_STEPS[step], budget: plan?.cost, finish: r.year,
      facts: [...fact('Stretch', stretch?.replace(/ To /, ' to ').replace('City Limits', 'city limits')), ...fact('Cost', plan && usd(plan.cost)), ...fact('Planned for', r.year)],
      agency: 'Deschutes County', links: [...(plan ? [{ label: `County road plan, page ${plan.page} of the PDF`, url: roadPlanUrl(plan.page) }] : []), COUNTY_MAP],
    }
  })
}
