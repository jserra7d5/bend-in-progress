import { useEffect, useState } from 'preact/hooks'
import { IMAGERY } from '../map.ts'
import { basemapOut, chosenPhoto, imagery, type PhotoYear } from '../state.ts'
import { Icon } from './Icon.tsx'

/** Switch between the street map and the city's aerial photos, or play through the years. */
export function TimeMachine() {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const step = () => {
      const i = IMAGERY.findIndex((x) => x.year === imagery.peek())
      if (i === IMAGERY.length - 1) { setPlaying(false); return }
      chosenPhoto.value = IMAGERY[i + 1]!.year
    }
    const timer = setInterval(step, 2200)
    return () => clearInterval(timer)
  }, [playing])
  const pick = (y: PhotoYear | null) => { setPlaying(false); chosenPhoto.value = y }
  const play = () => { if (playing) { setPlaying(false); return } chosenPhoto.value = IMAGERY[0]!.year; setPlaying(true) }
  const year = imagery.value, tucked = !basemapOut.value
  return (
    <div class={`time ${tucked ? 'tucked' : ''}`} inert={tucked}>
      <button type="button" class="base" aria-pressed={year === null} onClick={() => pick(null)}><span><Icon name="map" />Map</span></button>
      <div class="photos" role="group" aria-labelledby="photos-title">
        <p id="photos-title" aria-live="polite"><Icon name="camera" size={17} />{year === null ? 'Aerial photos by year' : `Aerial photo from ${year}`}</p>
        <div>
          {IMAGERY.map((i) => <button key={i.year} type="button" aria-label={`Aerial photo from ${i.year}`} aria-pressed={year === i.year} onClick={() => pick(i.year)}>{i.year}</button>)}
          <button type="button" class="play" aria-label={playing ? 'Pause' : 'Play the aerial photos through the years'} title={playing ? 'Pause' : 'Play through the years'} onClick={play}><Icon name={playing ? 'pause' : 'play'} size={18} /></button>
        </div>
      </div>
    </div>
  )
}
