# Bend in Progress

One map of what is being planned and built around Bend, Oregon: development, streets, parks and schools. It reads the agencies' own public systems live and links every project back to the official page. Tech demo; not affiliated with any agency.

```sh
npm install
npm run demo        # build + serve http://localhost:4310
```

Phone on the same network or tailnet: `HOST=0.0.0.0 npm run demo`, then open `http://<this-machine>:4310`.

| Command | Does |
|---|---|
| `npm run dev` | API with reload, plus Vite on :5173 |
| `npm run check` | typecheck and tests |
| `npm run preview` | build and (re)start the site in the background on :4310 |
| `npm run smoke` | visit the site in a real browser: laptop, phone, no WebGL |
| `npm run share` | test the current branch, then put it on a public preview address |
| `npm run golive` | merge the current branch, then confirm the live site works |
| `npm run seed` | refresh every source and update the committed offline copy |

## How it fits together

```
27 public sources ──> server/sources/*   fetch, keep only needed fields
                      server/store.ts    last good copy per source (memory > data/cache > data/seed)
                      server/compose.ts  pure: raw rows -> Project[]  (joins, de-dupes, plain language)
                      server/app.ts      /api/*, compressed once per refresh
                              │
                      web/src/state.ts   signals: filters, selection, place, imagery year
                      web/src/map.ts     MapLibre GL layers
                      web/src/map-basic.ts  Leaflet stand-in when the browser has no WebGL
                      web/src/components toolbar and its menus; project details as a side panel (laptop) or bottom sheet (phone)
```

Starts instantly from the committed copy, then refreshes in the background. If a source is down, its last good rows stay up and "Where this comes from" says so.

| Endpoint | Returns |
|---|---|
| `GET /api/projects` | `{ generatedAt, projects: Project[] }`, everything except routine permits |
| `GET /api/permits` | same shape, routine permits only (loaded when the box is checked) |
| `GET /api/search?q=` | `SearchHit[]`: addresses, tax lots, projects |
| `GET /api/parcel?taxlot=` or `?lng=&lat=` | `Parcel`: outline, acres, zoning, DIAL link. 400 / 404 / 502 with `{ error }` |
| `GET /api/export?format=geojson\|csv` | filtered projects; 400 with `{ error }` on a bad query |
| `GET /api/layers/districts\|zoning\|streets\|city-limits\|ugb\|expansion\|considered` | a whole reference layer as GeoJSON |
| `GET /api/lots/:x/:y` | tax lots in one zoom-14 map tile, as GeoJSON |
| `GET /api/lots/near?lng&lat&miles&format=csv` | tax lots inside or touching a circle, up to 2 miles; JSON without `format` |
| `GET /api/sources` | `SourceStatus[]`: row counts, age, last error |

### Deploying

Vercel builds from `main`. `npm run build:vercel` runs the tests, imports fresh data, then writes `.vercel/output`: static files plus one function (`server/vercel.ts`) that carries the data with it, answers at once, and refreshes stale sources after replying. The daily `refresh` workflow redeploys to keep the bundled copy recent; it needs a deploy hook URL in the `VERCEL_DEPLOY_HOOK` repository secret. Pages are marked `noindex` in `scripts/vercel-output.ts`.

People's names typed into applications are removed at import (`server/privacy.ts`). City and parks photos are not shown, because their reuse terms are unknown.

### Using it as a GIS layer

"Copy layer URL" in the table gives a live GeoJSON address with the current filters. In QGIS: Layer > Add Vector Layer > Protocol. Parameters (all optional, same names as in shared links):

`show` categories, `q` words, `stage` `kind` `district` `agency` (repeatable), `minValue` `maxValue` `minUnits` `minSqft`, `startFrom` `startTo` (ISO days), `finishFrom` `finishTo` (years), `bbox=w,s,e,n`, `near=lng,lat,miles`, `shapes=1` for street lines and project outlines instead of points, `download=1`.

Coordinates are WGS 84. The browser and this endpoint share one matcher, `shared/filter.ts`.

Types are in `shared/types.ts`. What each upstream system offers is in [docs/API_MAP.md](docs/API_MAP.md).
