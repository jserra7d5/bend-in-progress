import type { LngLat, Parcel } from '../shared/types.ts'
import { CITY, queryPage } from './lib/arcgis.ts'
import { isTaxlot, titleCase } from './lib/text.ts'

const LOTS = `${CITY}/CVW/FeatureServer/3`
const LAND = `${CITY}/Bend_Land_Information_System/FeatureServer/0`

const ZONES: Record<string, string> = {
  RL: 'Low-density homes', RS: 'Standard-density homes', RM: 'Medium-density homes', 'RM-10': 'Medium-density homes', RH: 'High-density homes',
  CB: 'Downtown business', CC: 'Neighborhood shops and services', CL: 'Commercial', CG: 'General commercial',
  ME: 'Mixed employment', MR: 'Riverfront mixed use', MN: 'Neighborhood mixed use', MU: 'Urban mixed use', PO: 'Professional offices',
  IL: 'Light industrial', IG: 'General industrial', PF: 'Public facilities', SM: 'Surface mining', UA: 'Future urban land',
}

/** Lots can straddle zones: "PF,RM" -> "Public facilities and medium-density homes". */
export function plainZoning(codes: string): string | undefined {
  const names = [...new Set(codes.split(/[,;]\s*/).map((c) => ZONES[c.trim()]))]
  if (names.some((n) => n === undefined)) return undefined
  return names.map((n, i) => (i ? n!.toLowerCase() : n)).join(' and ')
}

export const parcelByTaxlot = (taxlot: string): Promise<Parcel | undefined> => fetchParcel(`ParcelNo='${taxlot}'`)

export const parcelAt = ([lng, lat]: LngLat): Promise<Parcel | undefined> =>
  fetchParcel('1=1', { geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' })

async function fetchParcel(where: string, extra?: Record<string, string>): Promise<Parcel | undefined> {
  const [lot] = await queryPage<{ ParcelNo: string; AreaSQFT: number | null }>(LOTS, { where, fields: ['ParcelNo', 'AreaSQFT'], geometry: 'shape', extra })
  if (!lot?.shape || !isTaxlot(lot.a.ParcelNo)) return undefined
  const taxlot = lot.a.ParcelNo
  // Zoning is a nice-to-have: show the lot even if this second lookup fails.
  const [land] = await queryPage<{ Subdivision: string | null; ZONING: string | null; GIS_ACRES: number | null }>(LAND, {
    where: `TAXLOT='${taxlot}'`, fields: ['Subdivision', 'ZONING', 'GIS_ACRES'], geometry: 'none',
  }).catch(() => [])
  const zoning = land?.a.ZONING ?? undefined
  return {
    taxlot, shape: lot.shape, zoning, zoningLabel: zoning ? plainZoning(zoning) : undefined,
    acres: land?.a.GIS_ACRES ?? (lot.a.AreaSQFT ? lot.a.AreaSQFT / 43_560 : undefined),
    subdivision: land?.a.Subdivision?.trim() ? titleCase(land.a.Subdivision.trim()) : undefined,
    dialUrl: `https://dial.deschutes.org/results/taxlot?value=${taxlot}`,
  }
}
