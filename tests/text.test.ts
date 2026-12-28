import { describe, expect, it } from 'vitest'
import { cleanAddress, cleanPermitText, clip, decodeEntities, safeUrl, tenantName, unshout } from '../server/lib/text.ts'

describe('addresses', () => {
  it.each([
    ['245 NE 9TH ST, BEND, OR 97701', '245 NE 9th St'],
    ['0 SE SANTORINI ST, LOT:388, BEND, OR 97702', 'SE Santorini St, Lot 388'],
    ['63447 N HWY 97 , BEND, OR 97703', '63447 N Hwy 97'],
  ])('%s', (raw, nice) => expect(cleanAddress(raw)).toBe(nice))
  it('drops placeholders', () => { for (const v of ['No Primary', 'Multiple', '', null]) expect(cleanAddress(v)).toBeUndefined() })
})

describe('permit text', () => {
  it('removes counter notes and staff initials', () => {
    expect(cleanPermitText('Replace boiler.\n***No Conditions/No Expired*** SN')).toBe('Replace boiler.')
    expect(cleanPermitText('Tenant: The Forge - Cascade Ice Arena\nTech: Darcy\nNew indoor ice-skating rink')).toBe('New indoor ice-skating rink')
  })
  it('reads the tenant line', () => {
    expect(tenantName('Tenant: The Forge - Cascade Ice Arena\nTech: Darcy')).toBe('The Forge - Cascade Ice Arena')
    expect(tenantName('New house')).toBeUndefined()
  })
  it('unshouts capitals only', () => {
    expect(unshout('NEW 64 UNIT HOUSING COMMUNITY IN BEND. A 4 STORY BLDG')).toBe('New 64 unit housing community in Bend. A 4 story bldg')
    expect(unshout('Already Fine')).toBe('Already Fine')
  })
})

it('decodes entities, clips on sentences, and allows only web links', () => {
  expect(decodeEntities('Reed &#038; 15th &#8211; A&amp;B')).toBe('Reed & 15th – A&B')
  expect(clip('First sentence here. Second sentence is long.', 30)).toBe('First sentence here.')
  expect(safeUrl('http://www.bendoregon.gov/x')).toBe('https://www.bendoregon.gov/x')
  for (const bad of ['javascript:alert(1)', '-', null]) expect(safeUrl(bad)).toBeUndefined()
})
