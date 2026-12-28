import { expect, it } from 'vitest'
import { plainZoning } from '../server/parcel.ts'
import { addressTokens, asTaxlot, SearchIndex } from '../server/search.ts'

const index = new SearchIndex([
  ['1710 NW WALL ST', 'X1', 0, 0], ['710 NW WALL ST', '171232CA05700', -121.31, 44.05], ['245 NE 9TH ST', '171233CD02600', 0, 0], ['245 NE 9TH ST UNIT 2', '171233CD02600', 0, 0],
])
it('understands addresses as people write them', () => {
  expect(addressTokens('245 Northeast Ninth Street, Bend, OR 97701')).toEqual(['245', 'NE', '9TH', 'ST'])
  expect(index.addresses('710 wall', 5).map((h) => h.label)).toEqual(['710 NW Wall St'])
  expect(index.addresses('245 northeast 9th street bend oregon', 5)[0]!.label).toBe('245 NE 9th St')
})
it('finds tax lots however they are punctuated, once each', () => {
  expect(asTaxlot('17-12-33 cd 02600')).toBe('171233CD02600')
  expect(asTaxlot('710 wall')).toBeUndefined()
  expect(index.taxlots('171233CD', 5)).toHaveLength(1)
})
it('puts mixed zoning in plain words', () => {
  expect(plainZoning('PF,RM')).toBe('Public facilities and medium-density homes')
  expect(plainZoning('PF,XX')).toBeUndefined()
})
