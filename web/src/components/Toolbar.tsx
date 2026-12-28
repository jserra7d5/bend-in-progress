import { activeCount } from '../../../shared/filter.ts'
import { basemapOut, filter, listOut, menu, type MenuId, phone, showList, toggleMenu } from '../state.ts'
import { Icon } from './Icon.tsx'
import { SearchBox } from './SearchBox.tsx'

/** The one line along the top of the screen that everything opens from, and goes back to. */
export function Toolbar() {
  const button = (name: string, icon: Parameters<typeof Icon>[0]['name'], out: boolean, flip: () => void, badge = 0) =>
    <button type="button" aria-expanded={out} onClick={flip}><Icon name={icon} size={20} /><span>{name}</span>{badge > 0 && <b class="bubble" aria-label={`${badge} in use`}>{badge}</b>}</button>
  const menuButton = (id: MenuId, name: string, icon: Parameters<typeof Icon>[0]['name'], badge = 0) => button(name, icon, menu.value === id, () => toggleMenu(id), badge)
  return (
    <div class="top">
      <h1>Bend in Progress</h1>
      <SearchBox />
      <div class="tools" role="group" aria-label="Show or hide">
        {phone.value && menuButton('search', 'Search', 'search')}
        {menuButton('legend', 'Legend', 'legend')}
        {menuButton('layers', 'Layers', 'layers')}
        {button('Project Details', 'list', listOut.value, () => { if (listOut.value) listOut.value = false; else showList() })}
        {button('Basemap', 'map', basemapOut.value, () => { basemapOut.value = !basemapOut.value })}
        {menuButton('filters', 'Filters', 'filter', activeCount(filter.value))}
        {menuButton('table', 'Table', 'table')}
      </div>
    </div>
  )
}
