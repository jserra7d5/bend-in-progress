import { expect, it } from 'vitest'
import { parseIndex, parseProject, pickText } from '../server/sources/parks.ts'

it('reads project markers from the parks map', () => {
  const html = `<div class="marker trails" data-lat="44.08" data-lng="-121.37" data-col="trails">
 <h4><a href="https://www.bendparksandrec.org/project/north-shevlin/" rel="bookmark"> North Shevlin &#8211; Trail</a></h4>
 <p class="address">1100 NW Harmon Blvd, Bend, OR, USA</p></div>`
  expect(parseIndex(html)).toEqual([{ slug: 'north-shevlin', url: 'https://www.bendparksandrec.org/project/north-shevlin/', title: 'North Shevlin – Trail', trail: true, address: '1100 NW Harmon Blvd', point: [-121.37, 44.08] }])
})
it('counts reached phases and reads the fields', () => {
  const html = `<li class="planning current-in-planning">PLANNING</li><li class="design current-in-design">DESIGN</li><li class="permitting">PERMITTING</li>
  <h3>Project Overview</h3><p>Too short</p><p>The project plans include relocating the parking area closer to the road and adding a restroom.</p>
  <p><label>Total Funding Allocated :</label> $3.3 million</p><p><label>Estimated Completion :</label> Summer 2027</p>`
  expect(parseProject(html)).toMatchObject({ phase: 1, funding: '$3.3 million', finish: 'Summer 2027', text: expect.stringContaining('relocating') })
})
it('leads with what is being built, not closures or history', () => {
  expect(pickText([
    'Beginning Monday, Oct. 26 at 8 a.m., the parking lot is closed for construction activity. Please respect all construction fencing.',
    'Sawyer is one of Bend’s oldest and most beloved parks.',
    'The project plans include relocating the parking area, a permanent restroom and a river overlook.',
  ])).toBe('The project plans include relocating the parking area, a permanent restroom and a river overlook.\nBeginning Monday, Oct. 26 at 8 a.m., the parking lot is closed for construction activity.')
})
it('keeps a project that is listed but not pinned', () => {
  const link = (slug: string, name: string) => `<a href="https://www.bendparksandrec.org/project/${slug}/">${name}</a>`
  const got = parseIndex(link('deschutes-river-trail-south-study', 'Deschutes River Trail South Study') + link('deschutes-river-trail-south-study', 'Read More'))
  expect(got).toMatchObject([{ slug: 'deschutes-river-trail-south-study', title: 'Deschutes River Trail South Study', trail: true }])
})
