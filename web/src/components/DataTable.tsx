import { useMemo, useRef, useState } from 'preact/hooks'
import { STAGES, stageOf, toParams } from '../../../shared/filter.ts'
import { milesBetween } from '../../../shared/geo.ts'
import type { Project } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'
import { count, money, when } from '../format.ts'
import { enabled, filter, place, radius, select, selectedId, tableOpen, viewBounds, visible } from '../state.ts'
import { Badge, Icon } from './Icon.tsx'

type Value = string | number | undefined
interface Column { name: string; width: number; get: (p: Project) => Value; show?: (p: Project) => string; right?: boolean }
const STAGE_ORDER = Object.keys(STAGES)
const COLUMNS: Column[] = [
  { name: 'Project', width: 320, get: (p) => p.title },
  { name: 'Type', width: 210, get: (p) => p.kind },
  { name: 'Stage', width: 170, get: (p) => STAGE_ORDER.indexOf(stageOf(p)), show: (p) => p.steps?.[p.step ?? -1] ?? '' },
  { name: 'Agency status', width: 190, get: (p) => p.status },
  { name: 'Value', width: 120, right: true, get: (p) => p.budget, show: (p) => (p.budget ? `$${Math.round(p.budget).toLocaleString('en-US')}` : '') },
  { name: 'Homes', width: 80, right: true, get: (p) => p.units },
  { name: 'Sq ft', width: 100, right: true, get: (p) => p.sqft, show: (p) => p.sqft?.toLocaleString('en-US') ?? '' },
  { name: 'Filed', width: 120, get: (p) => p.start, show: (p) => (p.start ? when(p.start, true) : '') },
  { name: 'Finish', width: 140, get: (p) => p.finish, show: (p) => (p.finish ? when(p.finish) : '') },
  { name: 'Address', width: 210, get: (p) => p.address },
  { name: 'Neighborhood', width: 160, get: (p) => p.district },
  { name: 'Tax lot', width: 160, get: (p) => p.taxlots?.join(', ') },
  { name: 'Category', width: 200, get: (p) => CATEGORY[p.category].label },
  { name: 'Agency', width: 260, get: (p) => p.agency },
]
const WIDTH = COLUMNS.reduce((n, c) => n + c.width, 0)
const ROW = 40
type Scope = 'all' | 'view' | 'near'

function compare(a: Value, b: Value): number {
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true })
}

export function DataTable() {
  return tableOpen.value ? <Table /> : null
}

function Table() {
  const [sort, setSort] = useState({ i: 4, down: true })
  const [scope, setScope] = useState<Scope>('all')
  const [top, setTop] = useState(0)
  const [copied, setCopied] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const here = place.value, bounds = viewBounds.value, r = radius.value, all = visible.value
  const using: Scope = scope === 'near' && !here ? 'all' : scope

  const rows = useMemo(() => {
    const inScope = using === 'near' && here ? all.filter((p) => milesBetween(here.point, p.point) <= r)
      : using === 'view' && bounds ? all.filter(({ point: [x, y] }) => x >= bounds[0][0] && x <= bounds[1][0] && y >= bounds[0][1] && y <= bounds[1][1]) : all
    const get = COLUMNS[sort.i]!.get
    return [...inScope].sort((a, b) => {
      const x = get(a), y = get(b)
      // Blanks go last whichever way the column is sorted.
      if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined)
      return sort.down ? compare(y, x) : compare(x, y)
    })
  }, [all, using, using === 'near' ? here : null, using === 'near' ? r : 0, using === 'view' ? bounds : null, sort])

  const total = rows.reduce((n, p) => n + (p.budget ?? 0), 0), homes = rows.reduce((n, p) => n + (p.units ?? 0), 0)
  const query = toParams({
    ...filter.value,
    ...(using === 'view' && bounds && { bbox: [...bounds[0], ...bounds[1]] as [number, number, number, number] }),
    ...(using === 'near' && here && { near: { point: here.point, miles: r } }),
  }, enabled.value)
  const link = (format: string, extra = '&download=1') => `/api/export?format=${format}&${query}${extra}`
  const copy = () => {
    const url = new URL(link('geojson', ''), location.href).href
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) }, () => prompt('Copy this layer URL', url))
  }
  const first = Math.max(0, Math.floor(top / ROW) - 6), shown = rows.slice(first, first + 45)

  return (
    <section class="table" aria-label="Project table">
      <div class="table-bar">
        <h2>{count(rows.length, 'project')}</h2>
        <p>{[total ? `${money(total)} listed value` : '', homes ? count(homes, 'home') : ''].filter(Boolean).join(', ')}</p>
        <label><span class="sr">Area</span><select value={using} onChange={(e) => setScope(e.currentTarget.value as Scope)}>
          <option value="all">Everywhere</option><option value="view">Inside the map view</option>
          {here && <option value="near">Within {r} mi of {here.label}</option>}
        </select></label>
        <a class="quiet" href={link('csv')} download><Icon name="down" size={18} />CSV</a>
        <a class="quiet" href={link('geojson')} download><Icon name="down" size={18} />GeoJSON</a>
        <button type="button" class="quiet" title="A live GeoJSON address for QGIS or ArcGIS, with these filters applied" onClick={copy}><Icon name="link" size={18} />{copied ? 'Copied' : 'Copy layer URL'}</button>
        <button type="button" class="icon-btn close" aria-label="Close table" onClick={() => { tableOpen.value = false }}><Icon name="close" /></button>
      </div>
      <div class="table-scroll" ref={box} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        <table style={{ width: `${WIDTH}px` }} aria-rowcount={rows.length + 1}>
          <colgroup>{COLUMNS.map((c) => <col key={c.name} style={{ width: `${c.width}px` }} />)}</colgroup>
          <thead><tr>{COLUMNS.map((c, i) => (
            <th key={c.name} scope="col" class={c.right ? 'right' : ''} aria-sort={sort.i === i ? (sort.down ? 'descending' : 'ascending') : undefined}>
              <button type="button" onClick={() => { setSort({ i, down: sort.i === i ? !sort.down : Boolean(c.right) }); box.current?.scrollTo({ top: 0 }) }}>{c.name}{sort.i === i && <span aria-hidden="true">{sort.down ? ' ↓' : ' ↑'}</span>}</button>
            </th>))}</tr></thead>
          <tbody>
            {first > 0 && <tr aria-hidden="true" style={{ height: `${first * ROW}px` }}><td colSpan={COLUMNS.length} /></tr>}
            {shown.map((p, n) => (
              <tr key={p.id} aria-rowindex={first + n + 2} class={p.id === selectedId.value ? 'on' : ''} onClick={() => { select(p.id); if (matchMedia('(max-width: 800px)').matches) tableOpen.value = false }}>
                {COLUMNS.map((c, i) => {
                  const text = c.show ? c.show(p) : String(c.get(p) ?? '')
                  return <td key={c.name} class={c.right ? 'right' : ''} title={text}>{i === 0 ? <button type="button"><Badge category={p.category} size={22} /><span>{text}</span></button> : text}</td>
                })}
              </tr>
            ))}
            {first + shown.length < rows.length && <tr aria-hidden="true" style={{ height: `${(rows.length - first - shown.length) * ROW}px` }}><td colSpan={COLUMNS.length} /></tr>}
          </tbody>
        </table>
        {!rows.length && <p class="empty">No projects match. Remove a filter or widen the area.</p>}
      </div>
    </section>
  )
}
