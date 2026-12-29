/**
 * Use the site like a visitor would, on a laptop, a phone, and a browser without WebGL.
 * `npm run smoke` tests the preview; `npm run smoke -- https://…` tests any address.
 * Pictures of each land in .screenshots/ so the result can be looked at, not just passed.
 */
import { mkdir } from 'node:fs/promises'
import { chromium, type Browser, type BrowserContextOptions } from 'playwright'
import { stop } from './lib.ts'

const url = process.argv[2] ?? 'http://localhost:4310', shots = '.screenshots'
const laptop: BrowserContextOptions = { viewport: { width: 1440, height: 900 } }
const phone: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

const launch = (args: string[] = []): Promise<Browser> =>
  chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
    .catch(() => stop('No browser to test with. Run: npx playwright install chromium'))

async function visit(device: string, browser: Browser, options: BrowserContextOptions): Promise<string[]> {
  const problems: string[] = []
  const page = await (await browser.newContext(options)).newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', (e) => problems.push(`script error: ${e.message}`))
  // Only our own server counts; a slow map tile elsewhere isn't this change's fault.
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) problems.push(`HTTP ${r.status()} ${r.url()}`) })
  const tool = (label: string) => page.click(`.tools button:has-text("${label}")`)
  const search = async (text: string) => {
    if (options.isMobile) await tool('Search')
    await page.fill('.search input', text)
  }
  try {
    await page.goto(url)
    // The details start out of the way; one press brings the list.
    await page.locator('.panel.tucked').waitFor({ state: 'attached' })
    await page.locator('.rows li').first().waitFor({ state: 'attached' })
    await page.locator('.maplibregl-canvas, .leaflet-container').first().waitFor()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${shots}/${device}-1-start.png` })
    if (!(await page.locator('#map-info').isVisible())) await page.click('.map-info > button')
    await page.click('#map-info button:has-text("Map tips")')
    await page.locator('dialog.tips').waitFor()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${shots}/${device}-tips.png` })
    await page.click('dialog.tips .icon-btn')
    for (const [name, box] of [['Legend', '.legend'], ['Filters', '.menu.filters'], ['Table', '.menu.table']] as const) {
      await tool(name)
      await page.locator(box).waitFor()
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${shots}/${device}-${name.toLowerCase()}.png` })
    }
    await tool('Table')
    await search('1000 NW Wall')
    await page.locator('.hits li').first().waitFor()
    await page.keyboard.press('Enter')
    await page.locator('.lots-near').waitFor()
    await page.click('.radius button:has-text("¼ mile")')
    await page.locator('.near-title:has-text("¼ mile")').waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${shots}/${device}-radius.png` })
    await page.click('.radius .icon-btn')
    if (!(await page.locator('.place').count()) || (await page.locator('.radius').count())) problems.push('closing the radius bar should keep the spot')
    await tool('Layers')
    await page.check('.menu.layers label:has-text("Tax lots")')
    await page.check('.menu.layers label:has-text("Neighborhood")')
    await page.click('.menu.layers header button')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${shots}/${device}-2-address.png` })
    // On a phone, opening the layers puts the details away.
    if (options.isMobile) await tool('Details')
    await page.click('.place .back')
    await page.locator('.rows li button').first().click()
    await page.locator('.detail h2').waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${shots}/${device}-3-project.png` })
    // Close in, project names show over the newest photo, and the zoom buttons should keep the open project in sight.
    const photo = page.locator('.time button[aria-pressed=true][aria-label*="2026"]')
    for (let i = 0; i < 4 && !(await photo.count()); i++) { await page.click('.maplibregl-ctrl-zoom-in, .leaflet-control-zoom-in'); await page.waitForTimeout(900) }
    if (!(await photo.count())) problems.push('zooming in did not bring up the newest photo')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${shots}/${device}-close.png` })
    // Find a master plan by name and read about it.
    await search('Petrosa')
    await page.locator('.hits li:has-text("Master plan")').first().click()
    await page.locator('.detail h2:has-text("Petrosa")').waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${shots}/${device}-4-plan.png` })
    if (options.isMobile) {
      const box = page.viewportSize()!
      await page.mouse.move(box.width / 2, box.height * 0.3)
      await page.mouse.down()
      await page.mouse.move(box.width / 2 - 60, box.height * 0.24, { steps: 6 })
      await page.mouse.up()
      await page.locator('.panel.tucked').waitFor({ state: 'attached' })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${shots}/${device}-5-tucked.png` })
      await tool('Details')
      await page.locator('.detail h2:has-text("Petrosa")').waitFor()
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('the page scrolls sideways')
  } catch (e) {
    problems.push((e as Error).message.split('\n').slice(0, 3).join(' '))
    await page.screenshot({ path: `${shots}/${device}-problem.png` }).catch(() => {})
  }
  return problems.map((p) => `${device}: ${p}`)
}

await mkdir(shots, { recursive: true })
const [full, plain] = await Promise.all([launch(), launch(['--disable-3d-apis'])])
const problems = (await Promise.all([visit('laptop', full, laptop), visit('phone', full, phone), visit('no-webgl', plain, laptop)])).flat()
await Promise.all([full.close(), plain.close()])
if (problems.length) stop(`the site has problems at ${url}\n${problems.join('\n')}\nPictures: ${shots}/`)
console.log(`ok  site works on laptop, phone and without WebGL (${url}); pictures in ${shots}/`)
