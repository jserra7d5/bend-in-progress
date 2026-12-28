import { useEffect, useRef } from 'preact/hooks'
import { AreaView } from './components/AreaView.tsx'
import { DataTable } from './components/DataTable.tsx'
import { Detail } from './components/Detail.tsx'
import { ActiveFilters, FilterDialog, Tools } from './components/Filters.tsx'
import { Layers } from './components/Layers.tsx'
import { MapInfo } from './components/MapInfo.tsx'
import { MapLayers } from './components/MapLayers.tsx'
import { Panel } from './components/Panel.tsx'
import { PlaceView } from './components/PlaceView.tsx'
import { InView } from './components/ProjectList.tsx'
import { Rail } from './components/Rail.tsx'
import { SearchBox } from './components/SearchBox.tsx'
import { Disclaimer, SourceDialog } from './components/Sources.tsx'
import { TimeMachine } from './components/TimeMachine.tsx'
import { openArea, startLayers } from './layers.ts'
import { startMap } from './map.ts'
import { all, enabled, loadPermits, loadProjects, loadState, place, select, selectArea, selected } from './state.ts'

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
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement) && !document.querySelector('dialog[open]')) { select(null); selectArea(null) } }
    addEventListener('keydown', esc)
    return () => { destroy(); stopLayers(); clearInterval(timer); removeEventListener('keydown', esc) }
  }, [])

  const p = selected.value
  return (
    <>
      <div class="top"><h1>Bend in Progress</h1><SearchBox /><Tools /></div>
      <main ref={map} class="map" aria-label="Map of Bend" />
      <Rail />
      <TimeMachine />
      <MapLayers />
      <DataTable />
      <FilterDialog />
      <SourceDialog />
      <MapInfo />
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
