import { page, phone } from '../state.ts'
import { Page } from './Page.tsx'

export function TipsPage() {
  if (page.value !== 'tips') return null
  const small = phone.value, click = small ? 'Tap' : 'Click'
  return (
    <Page id="tips" title="Map tips">
      <h3>Finding things</h3>
      <ul>
        <li><b>Look up a place or project</b>{small ? 'Tap Search, then type' : 'Type in the search box'}. An address, a tax lot number or a project name all work.</li>
        <li><b>See what’s near an address</b>Search for it, then choose a radius from 500 feet to 1 mile. The details list every project and count the tax lots inside, with a list to download.</li>
        <li><b>Find where you are</b>{click} the target button below the zoom buttons. Your browser will ask before sharing your location.</li>
      </ul>
      <h3>Reading the map</h3>
      <ul>
        <li><b>Open a project</b>{click} any pin or dot. Zoom in where they crowd together.</li>
        <li><b>See tax lots</b>They appear as you zoom in, and their numbers a little closer. {click} a lot to read about it.</li>
        <li><b>Open a master plan</b>{click} its purple pin. Zoomed in, {click.toLowerCase()}ing the shaded area opens the tax lot there instead.</li>
        <li><b>Not sure what something is?</b>Open Legend. It explains whatever is showing right now.</li>
        <li><b>Too much on the map?</b>Turn boundaries, lots and street names off in Layers, and project types off in Filters.</li>
      </ul>
      <h3>Going further</h3>
      <ul>
        <li><b>Go back in time</b>Open Basemap and pick a year to see the city’s aerial photo. The play button runs from 2004 to 2026.</li>
        <li><b>Narrow the list</b>Filters narrows projects by stage, neighborhood, size, value and date. Project Details lists only what’s in view, so moving the map changes it.</li>
        <li><b>Work with the data</b>Open Table and choose a column heading to sort by it. You can download it as a spreadsheet (CSV) or for mapping software (GeoJSON).</li>
        <li><b>Share what you see</b>Copy the web address. It keeps the open project, filters, layers and photo year, but not an address you searched for or how far you’ve zoomed.</li>
        {small && <li><b>Get more map</b>Drag the map and every open box tucks away. Drag the bar at the top of the details up or down to resize them.</li>}
      </ul>
    </Page>
  )
}
