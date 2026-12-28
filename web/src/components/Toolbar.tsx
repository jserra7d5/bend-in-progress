import { activeCount } from '../../../shared/filter.ts'
import { basemapOut, filter, listOut, menu, type MenuId, phone, showList, toggleMenu } from '../state.ts'
import { Icon } from './Icon.tsx'
import { SearchBox } from './SearchBox.tsx'

const MENUS = [
  { id: 'filters', name: 'Filters', icon: 'filter' },
  { id: 'table', name: 'Table', icon: 'table' },
  { id: 'layers', name: 'Layers', icon: 'layers' },
  { id: 'legend', name: 'Legend', icon: 'legend' },
] as const

/** The one line along the top of the screen that everything opens from, and goes back to. */
export function Toolbar() {
  const n = activeCount(filter.value)
  const button = (name: string, icon: Parameters<typeof Icon>[0]['name'], out: boolean, flip: () => void, badge = 0) =>
    <button key={name} type="button" aria-expanded={out} onClick={flip}><Icon name={icon} size={20} /><span>{name}</span>{badge > 0 && <b class="bubble" aria-label={`${badge} in use`}>{badge}</b>}</button>
  const menuButton = (id: MenuId, name: string, icon: Parameters<typeof Icon>[0]['name'], badge = 0) => button(name, icon, menu.value === id, () => toggleMenu(id), badge)
  return (
    <div class="top">
      <h1>Bend in Progress</h1>
      <SearchBox />
      <div class="tools" role="group" aria-label="Show or hide">
        {phone.value && menuButton('search', 'Search', 'search')}
        {button('Project Details', 'list', listOut.value, () => { if (listOut.value) listOut.value = false; else showList() })}
        {MENUS.map((m) => menuButton(m.id, m.name, m.icon, m.id === 'filters' ? n : 0))}
        {button('Basemap', 'map', basemapOut.value, () => { basemapOut.value = !basemapOut.value })}
      </div>
    </div>
  )
}
