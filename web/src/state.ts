import { batch, computed, effect, signal } from '@preact/signals'
import { EMPTY, type Filter, fromParams, matcher, toParams } from '../../shared/filter.ts'
import { milesBetween } from '../../shared/geo.ts'
import { LAYERS, type LayerId } from '../../shared/layers.ts'
import type { Category, LngLat, Parcel, Project, SearchHit, Snapshot } from '../../shared/types.ts'

export interface Place { label: string; point: LngLat; taxlot?: string; parcel?: Parcel; 
  /** A street corner has no lot of its own. */
  parcelState: 'loading' | 'ready' | 'none' | 'street' }
export type Bounds = [LngLat, LngLat]
export type SheetSnap = 'peek' | 'half' | 'full'

/** Phones, held either way. The same rule is in styles.css. */
const small = matchMedia('(max-width: 800px), (max-height: 500px)')
export const phone = signal(small.matches)
/** A phone held sideways has room for the radius bar or the details, not both. */
const sideways = matchMedia('(max-height: 500px)')
small.addEventListener('change', () => { phone.value = small.matches })

const core = signal<Project[]>([])
const permits = signal<Project[]>([])
export const loadState = signal<'loading' | 'ready' | 'error'>('loading')
export const permitState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle')
export const generatedAt = signal('')

const DEFAULT_ON: Category[] = ['development', 'transportation', 'parks', 'schools', 'plans', 'closures']
const linked = (() => { try { return fromParams(new URL(location.href).searchParams) } catch { return { filter: EMPTY, categories: undefined } } })()
export const enabled = signal<ReadonlySet<Category>>(new Set(linked.categories ?? DEFAULT_ON))
export const filter = signal<Filter>({ ...linked.filter, bbox: undefined, near: undefined })
/** Bumped to ask the map to frame every matching project. */
export const frameResults = signal(0)
export const setFilter = (patch: Partial<Filter>): void => { filter.value = { ...filter.value, ...patch } }
export const clearFilter = (): void => { filter.value = EMPTY }
export const selectedId = signal<string | null>(null)
export const place = signal<Place | null>(null)
export const radius = signal(0.5)
/** The radius bar can be put away while its spot and circle stay on the map. */
export const radiusOut = signal(true)
export const viewBounds = signal<Bounds | null>(null)
export const zoom = signal(11)
const asked = new URL(location.href).searchParams
/** In the order of LAYERS, so an unchanged map keeps a short address. */
const DEFAULT_LAYERS = 'streets,lots,districts,city-limits,ugb'
export const PHOTO_YEARS = [2004, 2013, 2019, 2022, 2026] as const
export type PhotoYear = (typeof PHOTO_YEARS)[number]
/** Projects are named on the map from this close in. */
export const PROJECT_NAME_ZOOM = 15.5
/** The basemap someone chose: a photo's year, or null for the street map. Undefined until they choose, or a link does. */
export const chosenPhoto = signal<PhotoYear | null | undefined>(PHOTO_YEARS.find((y) => String(y) === asked.get('photo')))
/** The photo on show. Left alone, the newest one takes over close in, along with the project names. A choice always wins. */
export const imagery = computed<PhotoYear | null>(() => (chosenPhoto.value !== undefined ? chosenPhoto.value : zoom.value >= PROJECT_NAME_ZOOM ? PHOTO_YEARS.at(-1)! : null))
/** Reference layers switched on, apart from the projects themselves. */
export const layers = signal<ReadonlySet<LayerId>>(new Set((asked.get('layers') ?? DEFAULT_LAYERS).split(',').filter((l): l is LayerId => (LAYERS as readonly string[]).includes(l))))
/** The boxes that drop down from the toolbar. One at a time, so they never pile up. */
export type MenuId = 'search' | 'filters' | 'table' | 'layers' | 'legend'
const REMEMBER = 'layers-open'
/** The layers are open on a first visit to a laptop; after that, however this person left them. Storage can be blocked, so it is optional. */
export const menu = signal<MenuId | null>((() => {
  if (asked.has('table')) return 'table'
  if (phone.peek()) return null
  try { return localStorage.getItem(REMEMBER) === 'no' ? null : 'layers' } catch { return 'layers' }
})())
export function setMenu(next: MenuId | null): void {
  batch(() => {
    menu.value = next
    // A phone has room for a menu or the details, not both.
    if (phone.peek() && next && next !== 'search') listOut.value = false
  })
  if (phone.peek()) return
  try { localStorage.setItem(REMEMBER, next === 'layers' ? 'yes' : 'no') } catch { /* private window */ }
}
export const toggleMenu = (id: MenuId): void => setMenu(menu.peek() === id ? null : id)
export function toggleLayer(id: LayerId): void {
  const next = new Set(layers.value)
  if (!next.delete(id)) next.add(id)
  layers.value = next
}
export const sheet = signal<SheetSnap>('half')
/** The details and the basemap bar stay out of the way until asked for, or until a link needs them. */
export const listOut = signal(asked.has('area'))
export const basemapOut = signal(Boolean(chosenPhoto.peek()))
export type PageId = 'sources' | 'tips'
export const page = signal<PageId | null>(null)
export const infoOpen = signal(true)
/** Clear the way when someone moves the map. On a phone everything goes back to the toolbar. */
export function tuckBars(): void {
  infoOpen.value = false
  if (phone.peek()) batch(() => { listOut.value = false; basemapOut.value = false; menu.value = null })
}
export const showList = () => { if (phone.value) menu.value = null; listOut.value = true; if (sheet.value === 'peek') sheet.value = 'half' }
/** How much of the map's height the list covers on a phone. */
export const listCovers = (): boolean => phone.value && listOut.value && sheet.value !== 'peek'

/** The growth area being read about, as "layer/id", and where it was clicked. */
export const selectedArea = signal<{ key: string; point?: LngLat } | null>(asked.has('area') ? { key: asked.get('area')! } : null)
export function selectArea(key: string | null, point?: LngLat): void {
  batch(() => {
    selectedArea.value = key ? { key, point } : null
    if (key) { selectedId.value = null; place.value = null; showList() }
  })
}

export const all = computed(() => [...core.value, ...permits.value])
const byId = computed(() => new Map(all.value.map((p) => [p.id, p])))
/** Projects in the ticked categories, before other filters. Filter counts are drawn from these. */
export const candidates = computed(() => all.value.filter((p) => enabled.value.has(p.category)))
export const visible = computed(() => candidates.value.filter(matcher(filter.value)))
export const selected = computed(() => (selectedId.value ? byId.value.get(selectedId.value) : undefined))
/** Something is open and the map is already framed around it, so photos shouldn't move the view. */
export const framed = (): boolean => Boolean(selected.peek() ?? selectedArea.peek() ?? place.peek())
export const counts = computed(() => {
  const n: Partial<Record<Category, number>> = {}
  for (const p of all.value) n[p.category] = (n[p.category] ?? 0) + 1
  return n
})

const significance = (a: Project, b: Project) => (b.budget ?? 0) - (a.budget ?? 0) || (b.start ?? '').localeCompare(a.start ?? '')

export const inView = computed(() => {
  const box = viewBounds.value
  // Until the map is up (or if it can't start, e.g. no WebGL) the list still works, city-wide.
  const [[w, s], [e, n]] = box ?? [[-180, -90], [180, 90]]
  return visible.value.filter(({ point: [x, y], category }) => category !== 'cameras' && x >= w && x <= e && y >= s && y <= n).sort(significance)
})

/** Where the zoom buttons aim: whatever is open if it can be seen, or else the middle of the map that isn't covered. */
export function zoomTarget(): LngLat | undefined {
  const box = viewBounds.peek()
  if (!box) return undefined
  const [[w, s], [e, n]] = box, at = selected.peek()?.point ?? place.peek()?.point
  return at && at[0] >= w && at[0] <= e && at[1] >= s && at[1] <= n ? at : [(w + e) / 2, (s + n) / 2]
}

export const nearby = computed(() => {
  const here = place.value
  if (!here) return []
  return visible.value.filter((p) => p.category !== 'cameras')
    .map((p) => ({ p, miles: milesBetween(here.point, p.point) }))
    .filter((x) => x.miles <= radius.value).sort((a, b) => a.miles - b.miles)
})

export async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function loadProjects(): Promise<void> {
  try {
    const snap = await fetchJson<Snapshot>('/api/projects')
    batch(() => { core.value = snap.projects; generatedAt.value = snap.generatedAt; loadState.value = 'ready' })
  } catch { if (!core.value.length) { loadState.value = 'error'; showList() } }
}

export async function loadPermits(): Promise<void> {
  if (permitState.value === 'loading' || permitState.value === 'ready') return
  permitState.value = 'loading'
  try {
    permits.value = (await fetchJson<Snapshot>('/api/permits')).projects
    permitState.value = 'ready'
  } catch { permitState.value = 'error' }
}

export function toggle(c: Category): void {
  const next = new Set(enabled.value)
  if (!next.delete(c)) next.add(c)
  enabled.value = next
  if (c === 'permits' && next.has(c)) void loadPermits()
}

export function select(id: string | null): void {
  batch(() => {
    selectedId.value = id
    if (id) {
      const p = byId.value.get(id)
      if (p && !enabled.value.has(p.category)) toggle(p.category)
      selectedArea.value = null
      showList()
    }
  })
}

/** Keep the address bar in step, so any view can be shared or bookmarked. */
effect(() => {
  const q = toParams(filter.value, enabled.value)
  if (q.get('show') === DEFAULT_ON.join(',')) q.delete('show')
  if (selectedId.value) q.set('project', selectedId.value)
  if (selectedArea.value) q.set('area', selectedArea.value.key)
  if (menu.value === 'table') q.set('table', '1')
  const on = LAYERS.filter((l) => layers.value.has(l)).join(',')
  if (on !== DEFAULT_LAYERS) q.set('layers', on)
  if (chosenPhoto.value) q.set('photo', String(chosenPhoto.value))
  const next = q.size ? `?${q}` : location.pathname
  // Read the link's own project before the first write would drop it.
  queueMicrotask(() => history.replaceState(null, '', next))
})

export function closePlace(): void { place.value = null }
/** Bring the radius bar back, with room for it on a phone. */
export function showRadius(): void {
  batch(() => { radiusOut.value = true; if (sideways.matches) tuckBars(); else if (sheet.value === 'full') sheet.value = 'half' })
}

/** Show an address, lot or clicked spot, then fill in the lot outline when it arrives. */
export async function showPlace(at: { label?: string; point: LngLat; taxlot?: string; corner?: boolean }): Promise<void> {
  const next: Place = { label: at.label ?? 'This spot', point: at.point, taxlot: at.taxlot, parcelState: at.corner ? 'street' : 'loading' }
  batch(() => { select(null); selectedArea.value = null; place.value = next; radiusOut.value = true; if (sideways.matches) tuckBars(); else showList() })
  if (at.corner) return
  const query = at.taxlot ? `taxlot=${encodeURIComponent(at.taxlot)}` : `lng=${at.point[0]}&lat=${at.point[1]}`
  const parcel = await fetchJson<Parcel>(`/api/parcel?${query}`).catch(() => undefined)
  if (place.value !== next) return
  place.value = { ...next, label: at.label ?? (parcel ? `Tax lot ${parcel.taxlot}` : next.label), taxlot: parcel?.taxlot ?? at.taxlot, parcel, parcelState: parcel ? 'ready' : 'none' }
}

export const runSearch = (q: string, signal: AbortSignal): Promise<SearchHit[]> => fetchJson(`/api/search?q=${encodeURIComponent(q)}`, signal)

export async function chooseHit(hit: SearchHit): Promise<void> {
  if (hit.type !== 'project') { if (hit.point) await showPlace({ label: hit.label, point: hit.point, taxlot: hit.taxlot, corner: hit.type === 'intersection' }); return }
  if (!hit.projectId) return
  if (!byId.value.has(hit.projectId)) await loadPermits()
  place.value = null
  select(hit.projectId)
}
