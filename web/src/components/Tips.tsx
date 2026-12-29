import type { ComponentChildren } from 'preact'
import { page, phone } from '../state.ts'
import { Badge, Icon, type IconName } from './Icon.tsx'
import { Page } from './Page.tsx'
import { Swatch } from './Swatch.tsx'

/** The same picture as on the button it talks about. */
const Tool = ({ name }: { name: IconName }) => <i><Icon name={name} size={22} /></i>
const Tip = ({ art, title, children }: { art: ComponentChildren; title: string; children: ComponentChildren }) => (
  <li><span class="tip-art" aria-hidden="true">{art}</span><p><b>{title}</b>{children}</p></li>
)

export function TipsPage() {
  if (page.value !== 'tips') return null
  const small = phone.value, click = small ? 'Tap' : 'Click'
  return (
    <Page id="tips" title="Map tips">
      <h3>Finding things</h3>
      <ul>
        <Tip art={<Tool name="search" />} title="Look up a place or project">{small ? 'Tap Search, then type' : 'Type in the search box'}. An address, a tax lot number or a project name all work. For an intersection, type both streets, like Wall & Greenwood. The spot you pick gets a big blue dot, and close in its lot gets a thick blue outline.</Tip>
        <Tip art={<Tool name="radius" />} title="See what’s near an address">Search for it, then choose a radius from 500 feet to 1 mile. Closing the radius bar keeps the spot and its circle; “Change the radius” in the details brings it back. To remove them, clear the search box or go back to the list. The details list every project and count the tax lots inside, with a list to download.</Tip>
        <Tip art={<Tool name="target" />} title="Find where you are">{click} the target button below the zoom buttons. Your browser will ask before sharing your location.</Tip>
      </ul>
      <h3>Reading the map</h3>
      <ul>
        <Tip art={<Badge category="development" size={34} />} title="Open a project">{click} any pin or dot. Zoom in where they crowd together, and closer still to see their names.</Tip>
        <Tip art={<Swatch id="lots" />} title="See tax lots">They appear as you zoom in, and their numbers a little closer. {click} a lot to read about it.</Tip>
        <Tip art={<Badge category="plans" size={34} />} title="Open a master plan">{click} its purple pin. Zoomed in, {click.toLowerCase()}ing the shaded area opens the tax lot there instead.</Tip>
        <Tip art={<Tool name="legend" />} title="Not sure what something is?">Open Legend. It explains whatever is showing right now.</Tip>
        <Tip art={<><Tool name="layers" /><Tool name="filter" /></>} title="Too much on the map?">Turn boundaries, lots and street names off in Layers, and project types off in Filters.</Tip>
      </ul>
      <h3>Going further</h3>
      <ul>
        <Tip art={<Tool name="map" />} title="Go back in time">Open Basemap and pick a year to see the city’s aerial photo. The play button runs from 2004 to 2026. Close in, the newest photo comes up by itself; choose Map if you’d rather keep the street map.</Tip>
        <Tip art={<><Tool name="filter" /><Tool name="list" /></>} title="Narrow the list">Filters narrows projects by stage, neighborhood, size, value and date. Project Details lists only what’s in view, so moving the map changes it.</Tip>
        <Tip art={<Tool name="table" />} title="Work with the data">Open Table and choose a column heading to sort by it. You can download it as a spreadsheet (CSV) or for mapping software (GeoJSON).</Tip>
        <Tip art={<Tool name="link" />} title="Share what you see">Copy the web address. It keeps the open project, filters, layers and photo year, but not an address you searched for or how far you’ve zoomed.</Tip>
        {small && <Tip art={<Tool name="drag" />} title="Get more map">Drag the map and every open box tucks away. Drag the bar at the top of the details up or down to resize them.</Tip>}
      </ul>
    </Page>
  )
}
