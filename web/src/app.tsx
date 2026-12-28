import { useEffect, useRef } from 'preact/hooks'
import { AreaView } from './components/AreaView.tsx'
import { DataTable } from './components/DataTable.tsx'
import { Detail } from './components/Detail.tsx'
import { ActiveFilters, FilterMenu } from './components/Filters.tsx'
import { Layers } from './components/Layers.tsx'
import { Legend } from './components/Legend.tsx'
import { MapInfo } from './components/MapInfo.tsx'
import { MapLayers } from './components/MapLayers.tsx'
import { Panel } from './components/Panel.tsx'
import { PlaceView } from './components/PlaceView.tsx'
import { InView } from './components/ProjectList.tsx'
import { RadiusBar } from './components/RadiusBar.tsx'
import { Disclaimer, SourcesPage } from './components/Sources.tsx'
import { TimeMachine } from './components/TimeMachine.tsx'
import { TipsPage } from './components/Tips.tsx'
import { Toolbar } from './components/Toolbar.tsx'
import { openArea, startLayers } from './layers.ts'
import { startMap } from './map.ts'
import { all, enabled, loadPermits, loadProjects, loadState, menu, place, select, selectArea, selected, setMenu } from './state.ts'

const REFRESH_MS = 5 * 60_000

const linkedProject = new URL(location.href).searchParams.get('project')

async function openFromLink(): Promise<void> {
  const id = linkedProject
  if (enabled.peek().has('permits')) await loadPermits()
  if (!id) return
  if (!all.value.some((p) => p.id === id)) await loadPermits()
  if (all.value.some((p) => p.id === id)) select(id)
}

export function App() {
  const map = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Data first: the list must work even if the map can't.
    void loadProjects().then(openFromLink)
    const destroy = startMap(map.current!)
    const stopLayers = startLayers()
    const timer = setInterval(() => { if (!document.hidden) void loadProjects() }, REFRESH_MS)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement) && !document.querySelector('dialog[open]')) { if (menu.peek()) setMenu(null); else { select(null); selectArea(null) } } }
    addEventListener('keydown', esc)
    return () => { destroy(); stopLayers(); clearInterval(timer); removeEventListener('keydown', esc) }
  }, [])

  const p = selected.value
  return (
    <>
      <Toolbar />
      <main ref={map} class="map" aria-label="Map of Bend" />
      <TimeMachine />
      <MapLayers />
      <DataTable />
      <FilterMenu />
      <Legend />
      <SourcesPage />
      <TipsPage />
      <MapInfo />
      <RadiusBar />
      <Panel>
        {p ? <Detail key={p.id} p={p} /> : openArea.value ? <AreaView feature={openArea.value.feature} /> : (
          <>
            {place.value ? null : <Layers />}
            <ActiveFilters />
            {loadState.value === 'error' ? <p class="empty">Projects didn’t load. <button type="button" class="linkish" onClick={() => void loadProjects()}>Try again</button></p>
              : loadState.value === 'loading' ? <p class="empty">Loading projects…</p>
              : place.value ? <PlaceView /> : <InView />}
            <footer><p>An unofficial demo built on public data.</p><Disclaimer /></footer>
          </>
        )}
      </Panel>
    </>
  )
}
