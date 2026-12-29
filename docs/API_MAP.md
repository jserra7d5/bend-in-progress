# Public backends behind Bend's websites

Mapped 2026-12-28 by reading public service directories and the city's published web-map definitions. No logins, no bypassing of bot protection.

## Used

| System | Endpoint | Notes |
|---|---|---|
| City ArcGIS (about 280 services) | `services5.arcgis.com/JisFYcK2mIVg9ueP/arcgis/rest/services` | Behind data.bendoregon.gov and every city map. Open, CORS enabled, edited through the day. |
| Planning applications | `Planning/FeatureServer/0` | 21k rows. `OverallStatus='A'` is active. |
| Building permits | `Permit_Applications_Point/FeatureServer/0` | 167k rows, 2.5k active. Has valuation, units, owner. |
| Capital projects | `InfrastructureProjects_Public/FeatureServer/25` | `projid` joins to the bond dashboard's `Project_ID`. |
| Transportation bond | `GOBondDashboard_Lines/FeatureServer/0` | Budget, percent complete, target dates. |
| Road closures | `RoadClosure/FeatureServer/0` | Filter on `endtime` and `PUBLIC_VISIBLE`. |
| Addresses | `Site_Address_Points/FeatureServer/0` | 65k points with tax lot. Held in memory for search. |
| Tax lots | `CVW/FeatureServer/3` | All 57.5k lots, imported weekly and held in memory for the map layer and buffer lists. |
| One lot's details | `Bend_Land_Information_System/FeatureServer/0` | Zoning and subdivision, fetched one lot at a time. |
| Zoning, districts, streets | `Zoning/0`, `Neighborhood_Districts/0`, `Road_Centerlines/0` | Map layers, imported weekly. |
| Growth and master plans | `UGB_Expansion_Areas1`, `Special_Planned_Districts`, and `Planning` for applications not yet decided | Outlines and names only; homes and acres are in `server/plan-figures.ts`. Some plans are drawn twice or in pieces. |
| City limits and UGB | Deschutes County's ArcGIS Online, `services1.arcgis.com/znO8Hz1SuVVohYhZ` | Filter on `CITY='BEND'`. |
| Parks and schools outside the UGB | `Parks`, `Schools` and `Taxlots` on the county's ArcGIS Online | Schools are points, so the lot under each is used. |
| County land use applications | `maps.deschutes.org/arcgis/rest/services/CDDDepartment/ActiveLandUsePermits/MapServer/0` | Only the lots of those parks and schools are asked for. The copy on ArcGIS Online stopped in 2022. |
| School sites | `SchoolLots/FeatureServer/0` | Names the campus a permit sits on. |
| Aerial photos | `tiles.arcgis.com/tiles/JisFYcK2mIVg9ueP/.../{Imagery_2004, COB2013TilePkg, City_of_Bend_2019_Imagery, BendFirst (2022), Imagery_2026_Final}` | Standard web map tiles. |
| City project pages | `bendoregon.gov/wp-json/wp/v2/project` | WordPress REST. Current link, last edit, photo. |
| Parks projects | `bendparksandrec.org/about/current-projects/` | No API. Coordinates are in the page's map markers; phase is in each project page. robots.txt allows it. |
| Planning decisions since 2021 | Same `Planning` layer, `DecisionDate` | Closed applications too, so a project can say what was approved before. |
| Parks five-year plan, county road plan | PDFs, linked in `shared/links.ts` | Copied by hand into `server/parks-plan.ts` and `server/road-plan.ts`. |
| County road projects | `services1.arcgis.com/znO8Hz1SuVVohYhZ`, the layers behind the county's road project map | Project lines and yearly paving status. |
| ODOT project list | The list behind `oregon.gov/odot/projects`, read as JSON | No coordinates. robots.txt closes other paths (`_layouts`, `_vti_bin`), so use only this list. |
| ODOT TripCheck | `tripcheck.com/Scripts/map/data/{EVENT,cctvinventory}.js` | The JSON its own map loads. Undocumented; ODOT's official API needs a key. |

**Permit portal deep links**, taken from the city's own map popups:

```
https://cityview.ci.bend.or.us/Portal/Planning/StatusReference?referenceNumber=PLSPR20260055
https://cityview.ci.bend.or.us/Portal/Permit/StatusReference?referenceNumber=PRAD202600507
```

## Found but not used

| System | Why |
|---|---|
| DIAL (`dial.deschutes.org`) | `robots.txt` disallows all crawling. We link to it and never fetch it. |
| CityView portal | Behind bot protection. Linked only. |
| Bend-La Pine Schools (`bend.k12.or.us`) | Blocks automated requests. School projects come from city permits on district-owned land instead. |
| ODOT GIS (`gis.odot.state.or.us`) | Timed out on every attempt. Would add the statewide project list. |

## Data problems worked around

- Capital project records mostly hold links from the city's old website, and Portland Avenue's points to a waterline project. Links are matched to current pages by address **and** name.
- Permits are sometimes cloned for inspections, so the $77M Bend High permit appears twice. Same lot, value and size are merged.
- Permit text carries staff notes ("No Conditions/No Expired SN"). Stripped.
- Some target finish dates are years past. Hidden instead of shown as fact.
- "Value on permit" adds up the distinct building valuations in a project. It is not a construction budget.

- Files under `bendoregon.gov/wp-content/uploads` refuse automated downloads, and so does the development code at `bend.municipal.codes`. Linked only.

## Privacy

Permit rows include owner names. The importer keeps only "school", "park" or nothing, so private owners' names never reach the cache, the seed or the browser. Application titles are shown as filed and sometimes contain a surname.
