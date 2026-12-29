import { expect, it } from 'vitest'
import { composeFilings } from '../server/compose.ts'
import { cleanPermitText } from '../server/lib/text.ts'
import type { ApprovalRow, PermitRow, PlanningRow } from '../server/sources/city.ts'

const plan = (o: Partial<PlanningRow> = {}): PlanningRow => ({ group: 1, number: 'PLSPR20260001', title: 'Riverside Homes', type: 'Site Plan New Development', status: 'Administrative Review', review: null, units: null, address: '1 NW WALL ST, BEND, OR 97703', taxlot: '171200A000100', filed: '2026-01-01', point: [-121.3, 44.05], ...o })
const permit = (o: Partial<PermitRow> = {}): PermitRow => ({ group: 1, number: 'PRNC1', text: 'Four-story building with an elevator', type: 'New Construction/Installation', status: 'Permit(s) Issued', use: 'Multifamily Residential', value: 9_000_000, units: 52, sqft: 40_000, address: '1 NW WALL ST', taxlot: '171200A000100', filed: '2026-02-01', issued: '2026-04-01', point: [-121.3, 44.05], ...o })
const background = {
  publicLots: [], schoolSites: [], lots: [{ lot: '171200A000100', acres: 3.6, shape: { type: 'Point' as const, coordinates: [0, 0] } }],
  zoning: [{ zone: 'RM', shape: { type: 'Polygon' as const, coordinates: [[[-122, 44], [-121, 44], [-121, 45], [-122, 45], [-122, 44]]] } }],
}
const run = (planning: PlanningRow[], permits: PermitRow[], approvals: ApprovalRow[] = []) => composeFilings({ ...background, planning, permits, approvals }, '2026-12-29')[0]!

it('says what the permits are building, how big, and on what land', () => {
  expect(run([], [permit()]).summary).toBe('New apartment building of 40,000 sq ft, with 52 homes. It’s on a tax lot of 3.6 acres, zoned for medium-density homes.\nFour-story building with an elevator.')
})
it('adds up the homes in separate buildings, counting a repeated permit once', () => {
  const p = run([], [permit(), permit({ number: 'PRNC2' }), permit({ number: 'PRNC3', address: '3 NW WALL ST', units: 24, sqft: 20_000 })])
  expect(p.units).toBe(76)
  expect(p.summary).toContain('2 permits for new buildings of 40,000 and 20,000 sq ft, with 76 homes')
})
it('says what an application asks for before there are permits', () => {
  expect(run([plan({ type: 'Partition', title: null })], []).summary).toMatch(/^Divides the land into two or three lots\./)
})
it('explains a recent change and the plan it changes', () => {
  const change = plan({ type: 'Modification of Approval', title: 'Modification of Approval - PLSPR20240577', status: 'Approved - Monitoring Conditions', filed: '2026-04-27', decided: '2026-06-02' })
  const original: ApprovalRow = { group: 9, number: 'PLSPR20240577', title: 'Bakery Building - Addition', type: 'Site Plan', status: 'Approved', decided: '2025-03-11' }
  expect(run([change], [], [original]).summary).toContain('The city approved a change to the original plan in June 2026. The plan it changes, “Bakery Building - Addition”, was approved in March 2025.')
  expect(run([{ ...change, decided: undefined, status: 'Administrative Review' }], []).summary).toContain('A change to the approved plan was filed in April 2026. The city lists it as “Administrative Review”.')
  expect(run([{ ...change, filed: '2023-01-01', decided: '2023-02-01' }], []).summary).not.toContain('approved a change')
})
it('lists dated events newest first, with earlier approvals and nothing from the future', () => {
  const earlier: ApprovalRow = { group: 1, number: 'PLLD1', title: 'Riverside Homes', type: 'Subdivision', status: 'Approved - File Closed', filed: '2024-01-05', decided: '2024-06-01' }
  expect(run([plan()], [permit({ issued: '2027-01-01' })], [earlier]).activity).toEqual([
    { date: '2026-02-01', text: 'New apartment building, 40,000 sq ft: building permit filed' },
    { date: '2026-01-01', text: 'New development: application filed' },
    { date: '2024-06-01', text: 'Subdivision: approved' }, { date: '2024-01-05', text: 'Subdivision: application filed' },
  ])
})
it('keeps a revision note but drops the permit counter’s shorthand', () => {
  expect(cleanPermitText('Detached garage ***REVISION TO ADD A SECONDARY UNIT*** SN ***COB Water (meter added)*** SN *Needs addressing')).toBe('Detached garage REVISION TO ADD A SECONDARY UNIT')
})
