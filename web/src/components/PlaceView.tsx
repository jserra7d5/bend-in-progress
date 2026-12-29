import { useEffect, useState } from 'preact/hooks'
import { lotSize } from '../../../shared/layers.ts'
import { count, radiusLabel } from '../format.ts'
import { placeDistrict } from '../layers.ts'
import { chosenPhoto, closePlace, fetchJson, frameResults, imagery, layers, nearby, place, radius, radiusOut, setFilter, showRadius, toggleLayer } from '../state.ts'
import { Icon } from './Icon.tsx'
import { Rows } from './ProjectList.tsx'

/** How many tax lots the buffer touches, and the list to download. */
function LotsInBuffer({ query }: { query: string }) {
  const [n, setN] = useState<number>()
  useEffect(() => {
    const ctl = new AbortController()
    fetchJson<{ count: number }>(`/api/lots/near?${query}`, ctl.signal).then((r) => setN(r.count), () => { if (!ctl.signal.aborted) setN(undefined) })
    return () => ctl.abort()
  }, [query])
  if (!n) return null
  return (
    <div class="lots-near">
      <p><b>{count(n, 'tax lot')}</b> inside or touching this circle</p>
      <div class="actions">
        {!layers.value.has('lots') && <button type="button" class="quiet" onClick={() => toggleLayer('lots')}><Icon name="layers" size={18} />Show them</button>}
        <a class="quiet" href={`/api/lots/near?${query}&format=csv`} download><Icon name="down" size={18} />Download list</a>
      </div>
    </div>
  )
}

export function PlaceView() {
  const here = place.value
  if (!here) return null
  const { parcel } = here
  const items = nearby.value, district = placeDistrict.value
  return (
    <section class="place">
      <button type="button" class="back" onClick={closePlace}><Icon name="back" />Back to the list</button>
      <h2>{here.label}</h2>
      {here.parcelState === 'loading' && <p class="lot">Looking up the tax lot…</p>}
      {here.parcelState === 'street' && <p class="lot">Street intersection</p>}
      {here.parcelState === 'none' && <p class="lot">No tax lot details for this spot.</p>}
      {parcel && (
        <>
          <p class="lot">{[here.label.includes(parcel.taxlot) ? undefined : `Tax lot ${parcel.taxlot}`, parcel.acres ? lotSize(parcel.acres) : undefined, parcel.zoningLabel ?? (parcel.zoning && `Zoned ${parcel.zoning}`), parcel.subdivision && `${parcel.subdivision} subdivision`].filter(Boolean).join(' · ')}</p>
          <a href={parcel.dialUrl} target="_blank" rel="noopener noreferrer">Property record on Deschutes County DIAL</a>
        </>
      )}
      {district && <p class="lot">In the {district.replace(/ District$/, '')} neighborhood district. <button type="button" class="linkish" onClick={() => { setFilter({ districts: [district] }); closePlace(); if (!layers.value.has('districts')) toggleLayer('districts'); frameResults.value++ }}>See all its projects</button></p>}
      <div class="actions">
        {imagery.value !== 2004 && <button type="button" class="quiet" onClick={() => { chosenPhoto.value = 2004 }}><Icon name="camera" size={18} />Aerial photo of this spot in 2004</button>}
      </div>
      <LotsInBuffer query={`lng=${here.point[0]}&lat=${here.point[1]}&miles=${radius.value.toFixed(5)}`} />
      <h3 class="near-title">{count(items.length, 'project')} within {radiusLabel(radius.value)}</h3>
      {!radiusOut.value && <div class="actions"><button type="button" class="quiet" onClick={showRadius}><Icon name="radius" size={18} />Change the radius</button></div>}
      {items.length ? <Rows key={here.label} items={items} /> : <p class="empty">Nothing this close with these boxes checked. Try a wider radius.</p>}
    </section>
  )
}
