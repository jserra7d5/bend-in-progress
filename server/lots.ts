import type { Feature, FeatureCollection } from 'geojson'
import { bounds, gridCells, milesToShape, vertices } from '../shared/geo.ts'
import { splitTaxlot } from '../shared/layers.ts'
import type { LngLat } from '../shared/types.ts'
import { csvCell } from './export.ts'
import type { AddressRow, LotRow } from './sources/city.ts'

export interface NearLot { taxlot: string; acres?: number; feet: number; addresses: string[] }

/** Every tax lot, filed by map tile, so a screenful or a buffer never scans all 57,000. */
export class LotIndex {
  private readonly cells = new Map<string, number[]>()
  private readonly rows: LotRow[]
  constructor(rows: LotRow[]) {
    this.rows = rows
    rows.forEach((r, i) => {
      for (const key of gridCells(bounds(vertices(r.shape))!)) {
        const list = this.cells.get(key)
        if (list) list.push(i); else this.cells.set(key, [i])
      }
    })
  }

  /** Lots that cross tiles appear in each; `id` lets the browser drop the repeats. */
  cell(key: string): FeatureCollection {
    return { type: 'FeatureCollection', features: (this.cells.get(key) ?? []).map((i): Feature => {
      const { lot, acres, shape } = this.rows[i]!
      return { type: 'Feature', id: i, geometry: shape, properties: { lot, ...splitTaxlot(lot), acres } }
    }) }
  }

  /** Lots with any part inside the circle, nearest first. */
  near(point: LngLat, miles: number, addresses: AddressRow[]): NearLot[] {
    const dLat = miles / 69, dLng = dLat / Math.cos((point[1] * Math.PI) / 180)
    const box: [LngLat, LngLat] = [[point[0] - dLng, point[1] - dLat], [point[0] + dLng, point[1] + dLat]]
    const found = new Map<string, NearLot>()
    for (const i of new Set(gridCells(box).flatMap((k) => this.cells.get(k) ?? []))) {
      const { lot, acres, shape } = this.rows[i]!
      const away = milesToShape(point, shape)
      if (away > miles) continue
      const feet = Math.round(away * 5280), had = found.get(lot)
      if (!had || feet < had.feet) found.set(lot, { taxlot: lot, acres, feet, addresses: [] })
    }
    for (const [address, lot] of addresses) found.get(lot)?.addresses.push(address)
    return [...found.values()].sort((a, b) => a.feet - b.feet || a.taxlot.localeCompare(b.taxlot))
  }
}

export const lotsToCsv = (lots: NearLot[]): string =>
  `\uFEFF${[['tax_lot', 'addresses', 'acres', 'distance_ft', 'property_record'], ...lots.map((l) => [l.taxlot, l.addresses.join('; '), l.acres, l.feet, `https://dial.deschutes.org/results/taxlot?value=${l.taxlot}`])]
    .map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`
