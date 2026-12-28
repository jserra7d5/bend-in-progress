import { expect, it, vi } from 'vitest'
import { createApp, State } from '../server/app.ts'
import type { Project } from '../shared/types.ts'

const project = (id: string, category: Project['category']): Project => ({ id, category, title: id, kind: 'x', point: [0, 0], links: [], agency: 'x' })
const state = new State()
state.setProjects([project('a', 'parks'), project('b', 'permits')], '2026-01-01T00:00:00Z')
const parcels = { byTaxlot: vi.fn(async () => undefined), at: vi.fn(async () => { throw new Error('down') }) }
const app = createApp(state, () => [], parcels)

it('splits routine permits out of the main payload and answers 304 when unchanged', async () => {
  const res = await app.request('/api/projects')
  expect(((await res.json()) as { projects: Project[] }).projects.map((p) => p.id)).toEqual(['a'])
  const again = await app.request('/api/projects', { headers: { 'if-none-match': res.headers.get('etag')! } })
  expect(again.status).toBe(304)
})
it('rejects bad parcel input before it reaches the city’s server', async () => {
  for (const q of ['', '?taxlot=1%27%20OR%201=1', '?lng=abc&lat=1']) expect((await app.request(`/api/parcel${q}`)).status).toBe(400)
  expect(parcels.byTaxlot).not.toHaveBeenCalled()
  expect((await app.request('/api/parcel?taxlot=171233CD02600')).status).toBe(404)
  expect((await app.request('/api/parcel?lng=-121&lat=44')).status).toBe(502)
})
