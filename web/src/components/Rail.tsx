import { layersOpen, listOut, basemapOut, showLayers, showList } from '../state.ts'
import { Icon } from './Icon.tsx'

/** Layers and Project Details would cover the whole map between them, so opening one puts the other away. */
const flipLayers = () => { if (!layersOpen.value) listOut.value = false; showLayers(!layersOpen.value) }

/** Buttons on a phone's left edge that slide each bar out over the map, or tuck it away again. */
export function Rail() {
  const bars = [
    { name: 'Layers', icon: 'layers', out: layersOpen.value, flip: flipLayers },
    { name: 'Basemap', icon: 'map', out: basemapOut.value, flip: () => { basemapOut.value = !basemapOut.value } },
    { name: 'Project Details', icon: 'list', out: listOut.value, flip: () => { if (listOut.value) listOut.value = false; else showList() } },
  ] as const
  return (
    <div class="rail" role="group" aria-label="Show or hide">
      {bars.map((b) => <button key={b.name} type="button" aria-pressed={b.out} onClick={b.flip}><Icon name={b.icon} size={20} />{b.name}</button>)}
    </div>
  )
}
