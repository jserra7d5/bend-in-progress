import { expect, it } from 'vitest'
import { isHome, scrubBusinessText, scrubHomeText, scrubTitle } from '../server/privacy.ts'

it('drops sentences on home permits that might name someone', () => {
  expect(scrubHomeText('Zzyzx Residence. New two story addition with garage.', null)).toBe('New two story addition with garage.')
  expect(scrubHomeText('Per Jane Qwertson\nreplace the roof', null)).toBe('replace the roof')
  expect(scrubHomeText('Baker Residence', null)).toBeNull()
  expect(scrubHomeText('replace the roof 541-555-0100', null)).toBe('replace the roof')
  expect(scrubHomeText('New home on Qwerty', '12 NW QWERTY ST')).toBe('New home on Qwerty')
})
it('keeps business names but not people cited on business permits', () => {
  expect(scrubBusinessText('Zzyzx Collision Center. Contact: Jane Qwertson.')).toBe('Zzyzx Collision Center.')
  expect(scrubBusinessText('Tenant: Zzyzx Tacos\nTech: Jane\nNew hood, call 541-555-0100 or a@b.com')).toBe('Tenant: Zzyzx Tacos\n\nNew hood, call  or ')
})
it('removes applicant surnames from small land-use titles', () => {
  for (const t of ['Zzyzx Partition', 'Zzyzx ADU', 'Zzyzx Trust', 'STR Permit- Zzyzx']) expect(scrubTitle(t), t).toBeNull()
  expect(scrubTitle('Zzyzx Wedge', 'Middle Housing Land Division')).toBeNull()
  for (const t of ['Antioch Church Addition', 'Stevens Ranch Phase 2', 'Zzyzx Apartments']) expect(scrubTitle(t), t).toBe(t)
})
it('tells homes from businesses', () => {
  expect([isHome('Single Family Dwelling'), isHome(null), isHome('Commercial or Industrial'), isHome('Multifamily Residential')]).toEqual([true, true, false, false])
})
