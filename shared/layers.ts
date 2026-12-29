/** Reference layers people can switch on over the map. */
export const LAYERS = ['streets', 'lots', 'districts', 'zoning', 'city-limits', 'ugb', 'expansion', 'considered', 'places'] as const
export type LayerId = (typeof LAYERS)[number]
/** Outlines of growth areas, bottom to top. The city limits' thin dashes run on top of the wider UGB line, so both show where they meet. All are drawn and served the same way. */
export const AREA_LAYERS = ['places', 'expansion', 'considered', 'ugb', 'city-limits'] as const satisfies readonly LayerId[]
export type AreaLayerId = (typeof AREA_LAYERS)[number]

export const ZONE_GROUPS = {
  homes: { label: 'Homes', color: '#f5c518' },
  shops: { label: 'Shops and offices', color: '#e5383b' },
  mixed: { label: 'Mixed use', color: '#ff8fc7' },
  industry: { label: 'Industrial', color: '#8a63d2' },
  public: { label: 'Public', color: '#2f9be0' },
  future: { label: 'Future urban', color: '#8b8f8c' },
} as const
export type ZoneGroup = keyof typeof ZONE_GROUPS

export function zoneGroup(code: string): ZoneGroup {
  if (/^UA/.test(code)) return 'future'
  if (/^R/.test(code)) return 'homes'
  if (/^M/.test(code)) return 'mixed'
  if (/^I/.test(code)) return 'industry'
  if (/^PF/.test(code)) return 'public'
  return 'shops'
}

/** "171232DB02301" is lot 2301 on assessor's map 171232DB. */
export const splitTaxlot = (lot: string): { map: string; num: string } =>
  lot.length === 13 ? { map: lot.slice(0, 8), num: lot.slice(8) } : { map: '', num: lot }

/** Acres for land, square feet for small city lots. */
export const lotSize = (acres: number): string =>
  acres >= 0.5 ? `${acres.toFixed(acres >= 10 ? 0 : 1)} acres` : `${(Math.round((acres * 43_560) / 10) * 10).toLocaleString('en-US')} sq ft`
