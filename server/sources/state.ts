import type { LngLat } from '../../shared/types.ts'
import { getJson } from '../lib/http.ts'
import { stripHtml } from '../lib/text.ts'
import { scrubBusinessText } from '../privacy.ts'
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

const ODOT = 'https://www.oregon.gov/odot/Projects'

export interface OdotRow {
  number: string; title: string; phase: string; text: string; cost?: string; schedule?: string; updated: string; point: LngLat
  /** The city's own number, when it lists the same project. */
  cityCode?: string
}

/**
 * ODOT's list says which city a project is in but not where, so each is placed by hand on the streets,
 * crossings or addresses it names. `null` means it has no one place. Keyed by ODOT's project number.
 */
const ODOT_PLACES: Record<string, { point: LngLat; cityCode?: string } | null> = {
  '20714': { point: [-121.341819, 43.966178] }, // The High Desert Museum, where its two phases meet.
  '23735': { point: [-121.33251, 43.995608] }, // US 97 between Romaine Village Way and Knott Road.
  US97BakerRd: { point: [-121.335078, 43.992132] },
  '22791': { point: [-121.304967, 44.091483] },
  '00006': { point: [-121.263687, 44.054893] }, // 27th Street, midway along the study.
  '22607': { point: [-121.30531, 44.06765] },
  '20073': { point: [-121.3024, 44.05996] },
  '24108': { point: [-121.287676, 44.065695] },
  '24495': { point: [-121.29358, 44.10931] },
  '20378': { point: [-121.32966, 44.09139], cityCode: '1TABB' },
  '23494': { point: [-121.3066, 44.05795], cityCode: '1GHAO' },
  '21756': null, // Culverts along 100 miles of US 20.
  '23551': null, // Chargers at seven ODOT yards around the state.
  DeschutesTriangle: null, // A trail study between three cities.
}

interface OdotItem { Title: string; Project_x0020_Number: string; Project_x0020_Current_x0020_stat: string; Project_x0020_City: string[] | null; Project_x0020_Description: string | null; Project_x0020_About: string | null; Project_x0020_Cost_x0020_and_x00: string | null; Project_x0020_Schedule: string | null; Modified: string }

/** Keep line breaks in ODOT's rich text as commas, so a list of dates stays readable. */
const lines = (html: string | null): string | undefined =>
  stripHtml((html ?? '').replace(/\u200b/g, '').replace(/<a [\s\S]*?<\/a>/g, ' ').replace(/<\/(p|li|div)>/g, ' ¶ ')).split('¶').map((s) => s.trim().replace(/[.;]$/, '')).filter(Boolean)
    .reduce((all, s) => (!all ? s : /:$/.test(all) ? `${all} ${s}` : `${all}; ${s}`), '') || undefined

export function parseOdot(items: OdotItem[]): OdotRow[] {
  return items.flatMap((x) => {
    const number = x.Project_x0020_Number?.trim(), phase = x.Project_x0020_Current_x0020_stat, place = ODOT_PLACES[number]
    if (/completed/i.test(phase)) return []
    if (place === undefined && x.Project_x0020_City?.includes('Bend')) console.warn(`[odot] ${number} "${x.Title}" has no place yet, so it is left out; add it to ODOT_PLACES`)
    if (!place) return []
    const text = stripHtml((x.Project_x0020_About || x.Project_x0020_Description || '').replace(/\u200b/g, ''))
    return [{
      number, title: stripHtml(x.Title).replace(/\bU\.S\. ?/g, 'US ').replace(/\s*\(Bend\)$/, '').replace(/\s+/g, ' ').trim(), phase, text: scrubBusinessText(text) ?? '',
      cost: lines(x.Project_x0020_Cost_x0020_and_x00), schedule: lines(x.Project_x0020_Schedule), updated: x.Modified.slice(0, 10), ...place,
    }]
  })
}

export const odotProjects = defineSource<OdotRow>({
  id: 'odot-projects', label: 'ODOT project list', url: 'https://www.oregon.gov/odot/projects/pages/default.aspx', ttlMinutes: 24 * 60,
  async fetch() {
    const fields = ['Title', 'Project_x0020_Number', 'Project_x0020_Current_x0020_stat', 'Project_x0020_City', 'Project_x0020_Description', 'Project_x0020_About', 'Project_x0020_Cost_x0020_and_x00', 'Project_x0020_Schedule', 'Modified']
    // One page holds the whole state's list (about 320) with room to spare.
    const { value } = await getJson<{ value: OdotItem[] }>(`${ODOT}/_api/web/GetList('/odot/Projects/Lists/Project%20List')/items?$top=2000&$select=${fields.join(',')}`)
    const rows = parseOdot(value)
    if (!rows.length) throw new Error('No Bend projects in ODOT’s list; its layout may have changed')
    return rows
  },
})
