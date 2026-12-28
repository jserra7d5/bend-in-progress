# Decisions

Choices that would be easy to undo by accident, and why they were made. Newest at the bottom.

- **We keep our own copy of the data rather than passing requests through.** One project can combine several filings, so all the rows are needed to match them. It also keeps the map fast, and up when a city server isn't.
- **The committed copy in `data/seed` is what the site wakes up with.** Vercel forgets everything between visits. A daily job rebuilds the site with fresh data. Day-old data is fine for now.
- **Projects load before the map.** An earlier version waited for the map and showed nothing when the map couldn't start.
- **A second, plainer map exists** for browsers without WebGL. It uses OpenStreetMap's volunteer-run tiles, which are not meant for heavy traffic.
- **Small land-use titles are replaced with "Partition at 123 Main St".** They are usually the applicant's surname. Home descriptions keep only sentences made of ordinary building words. This drops some harmless text on purpose.
- **City and parks photos were removed** because their reuse terms are unknown.
- **Search engines are asked to stay away** (`noindex`) until the city confirms reuse of its data and aerial photos.
- **Pins react only where they are drawn.** They used to catch the mouse in a larger square.
- **The search radius is measured from the address or clicked point**, not the lot's edge. An official notice list may need the lot line.
- **The repository is public** because Vercel's free plan only lets several people publish from a public one.
- **Previews are public and expire after about a month**, which is Vercel's default. They need no login, so they can be shared to try out.
- **Homes and acres in master plans are copied by hand** into `server/plan-figures.ts`, with a link to each document. They came from summaries, because those sites refuse automated visits, and the page says so until someone checks them. The city's map data has only outlines and names. A figure we couldn't find reads "Not listed", never zero or a guess.
- **"Considered for expansion" shows only the two sites offered in 2024.** The city's next growth plan hasn't published candidate areas yet.
- **Every tool opens from one line along the top, and the map starts almost clear.** One menu is open at a time. Picking something opens the details, and dragging the map on a phone puts everything away.
- **Master plans are a project type, not a map layer.** They sit in the list, table, filters and downloads with everything else. A plan's own application is folded into it so it doesn't show twice.
- **Zoomed in with tax lots on, clicking inside a master plan opens the tax lot.** Plans cover whole neighborhoods, so otherwise no lot there could be clicked. The plan opens from its pin.
- **Clicking inside an expansion area opens it instead of the tax lot.** The details have a button for the lot at that spot.
- **The UGB is a wide line with the city limits as thin dashes on top**, because they follow the same edge for miles.
- **City data names the major streets until zoom 13.** The basemap has almost none that far out.
- **The map can't be turned or tilted.** The compass button was removed on request, and without it a turned map has no obvious way back.
- **Names wait for room.** A neighborhood's name shows once it fits inside its outline, a master plan's from zoom 14.7, and other projects' from zoom 15.5. A lot number in the way of a project's name moves to another spot inside its lot, or drops out if there is none. The first two used to cover the map at the opening view.
- **The "i" box holds the disclaimer, the "unofficial" note, and links to the sources and tips.** It is open on arrival so everyone sees it once, because the project panel that also says "unofficial" starts hidden.
- **The small street map credit in the corner has to stay.** OpenStreetMap, OpenMapTiles and OpenFreeMap require it on the map itself. Everything else is listed under Sources.
- **The newest aerial photo takes over at the zoom where projects are named**, until someone chooses a basemap; then their choice stays for the visit. Shared links carry only a chosen photo.
