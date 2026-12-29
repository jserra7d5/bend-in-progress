import { expect, it } from 'vitest'
import { composeCounty } from '../server/compose.ts'
import { outsidePlaces } from '../server/growth.ts'
import { type CountyRow, mergePlaces, type PlaceRow } from '../server/sources/county.ts'
import { shapeAcres } from '../shared/geo.ts'

const row: CountyRow = { number: '247-25-000705-SP', type: 'Site Plan', title: 'Site Plan Review for Tumalo Community School Expansion', status: 'Appeal Filed', filed: '2025-11-25', address: '19835 2ND ST BEND, OR 97703', taxlot: '161231A001200', owner: 'schools', place: 'Tumalo Community School', url: 'https://example.com/', point: [-121.33, 44.15] }
const square = (x: number): PlaceRow['shape'] => ({ type: 'Polygon', coordinates: [[[x, 44], [x + 0.01, 44], [x + 0.01, 44.01], [x, 44.01], [x, 44]]] })
const park = (x: number, lot: string): PlaceRow => ({ owner: 'parks', name: 'Tillicum Park/Chase Ranch', taxlots: [lot], shape: square(x) })

it('turns a county application at a school into a school project', () => {
  expect(composeCounty(row)).toMatchObject({ category: 'schools', title: 'Tumalo Community School Expansion', status: 'Appeal filed', address: '19835 2nd St', agency: 'Deschutes County' })
  expect(composeCounty(row).explainer).toContain('The county checks')
  expect(composeCounty({ ...row, title: null }).title).toBe('Tumalo Community School: county site plan application')
})
it('joins the lots of one park', () => {
  const [one, ...others] = mergePlaces([park(-121.4, 'a'), park(-121.38, 'b')])
  expect(others).toEqual([])
  expect(one!.taxlots).toEqual(['a', 'b'])
  // A hundredth of a degree each way is about 219 acres here.
  expect(shapeAcres(one!.shape)).toBeCloseTo(2 * 219.8, -1)
  expect(outsidePlaces([one!])[0]!.info).toMatchObject({ name: 'Tillicum Park/Chase Ranch', label: 'Park' })
})
