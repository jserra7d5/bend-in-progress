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
- **The buffer is measured from the address or clicked point**, not the lot's edge. An official notice list may need the lot line.
- **The repository is public** because Vercel's free plan only lets several people publish from a public one.
- **Previews are public and expire after about a month**, which is Vercel's default. They need no login, so they can be shared to try out.
- **Homes and acres in master plans are copied by hand** into `server/plan-figures.ts`, with a link to each document. They came from summaries, because those sites refuse automated visits, and the page says so until someone checks them. The city's map data has only outlines and names. A figure we couldn't find reads "Not listed", never zero or a guess.
- **"Considered for expansion" shows only the two sites offered in 2024.** The city's next growth plan hasn't published candidate areas yet.
- **Dragging the map on a phone tucks every bar off the left edge.** The buttons there bring them back, and picking something brings the details back. Tucking isn't remembered for the next visit.
- **Clicking inside a plan or expansion area opens it instead of the tax lot.** The details have a button for the lot at that spot.
