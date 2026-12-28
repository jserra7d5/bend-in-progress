import type { LngLat } from '../../shared/types.ts'
import { getJson } from '../lib/http.ts'
import { defineSource } from './source.ts'

const TRIPCHECK = 'https://tripcheck.com'
const inBend = (lng: number | null, lat: number | null): boolean =>
  lng !== null && lat !== null && lng > -121.42 && lng < -121.2 && lat > 43.96 && lat < 44.16

/** Highway notices often start just outside town, so they get a wider box. */
const nearBend = (lng: number | null, lat: number | null): boolean =>
  lng !== null && lat !== null && lng > -121.5 && lng < -121.1 && lat > 43.88 && lat < 44.25

export interface CameraRow { id: number; title: string; image: string; point: LngLat }

export const cameras = defineSource<CameraRow>({
  id: 'cameras', label: 'ODOT TripCheck road cameras', url: TRIPCHECK, ttlMinutes: 24 * 60,
  async fetch() {
    const { features } = await getJson<{ features: { attributes: { cameraId: number; filename: string; title: string; latitude: number; longitude: number } }[] }>(
      `${TRIPCHECK}/Scripts/map/data/cctvinventory.js`)
    return features.flatMap(({ attributes: a }) => inBend(a.longitude, a.latitude) ? [{
      id: a.cameraId, title: a.title.trim(), point: [a.longitude, a.latitude] as LngLat,
      image: `${TRIPCHECK}/RoadCams/cams/${encodeURIComponent(a.filename)}`,
    }] : [])
  },
})

export interface HighwayRow { id: string; route: string; name: string; text: string; page?: string; updated: string; points: LngLat[] }

export const highwayWork = defineSource<HighwayRow>({
  id: 'highway', label: 'ODOT TripCheck highway work', url: TRIPCHECK, ttlMinutes: 10,
  async fetch() {
    const { features } = await getJson<{ features: { attributes: {
      tocsEventId: string; eventTypeId: string; route: string; eventSubTypeName: string; comments: string | null; tmddOther: string | null; lastUpdated: string
      startLongitude: number | null; startLatitude: number | null; endLongitude: number | null; endLatitude: number | null
    } }[] }>(`${TRIPCHECK}/Scripts/map/data/EVENT.js`)
    return features.flatMap(({ attributes: a }) => {
      if (a.eventTypeId !== 'RW' || !nearBend(a.startLongitude, a.startLatitude)) return []
      const points: LngLat[] = [[a.startLongitude!, a.startLatitude!]]
      if (nearBend(a.endLongitude, a.endLatitude)) points.push([a.endLongitude!, a.endLatitude!])
      const [text = '', links = ''] = (a.tmddOther ?? '').split('<!--Links Start Here-->')
      return [{
        id: a.tocsEventId, route: a.route, name: a.eventSubTypeName, updated: a.lastUpdated.slice(0, 10), points,
        text: [text.trim(), text.trim() ? '' : a.comments].filter(Boolean).join(' '), page: links.match(/\((https:\/\/[^)\s]+)\)/)?.[1],
      }]
    })
  },
})
