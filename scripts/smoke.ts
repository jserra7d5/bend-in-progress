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

async function visit(name: string, browser: Browser, options: BrowserContextOptions): Promise<string[]> {
  const problems: string[] = []
  const page = await (await browser.newContext(options)).newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', (e) => problems.push(`script error: ${e.message}`))
  // Only our own server counts; a slow map tile elsewhere isn't this change's fault.
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) problems.push(`HTTP ${r.status()} ${r.url()}`) })
  try {
    await page.goto(url)
    await page.locator('.rows li').first().waitFor()
    await page.locator('.maplibregl-canvas, .leaflet-container').first().waitFor()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${shots}/${name}-1-start.png` })
    await page.fill('.search input', '1000 NW Wall')
    await page.locator('.hits li').first().waitFor()
    await page.keyboard.press('Enter')
    await page.locator('.lots-near').waitFor()
    if (!(await page.locator('.map-layers').isVisible())) await page.click(':is(.tools, .rail) button:has-text("Layers"):visible')
    await page.click('.map-layers label:has-text("Tax lots")')
    await page.click('.map-layers label:has-text("Neighborhood")')
    await page.click('.map-layers header button')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${shots}/${name}-2-address.png` })
    // On a phone, opening the layers puts the details away.
    if (options.isMobile) await page.click('.rail button:has-text("Details")')
    await page.click('.place .back')
    await page.locator('.rows li button').first().click()
    await page.locator('.detail h2').waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${shots}/${name}-3-project.png` })
    // Layers button, choose a plan by name, read about it.
    await page.click(':is(.tools, .rail) button:has-text("Layers"):visible')
    await page.click('.map-layers label:has-text("Master plans")')
    await page.click('.map-layers label:has-text("Urban growth")')
    await page.click('.area-list summary')
    await page.click('.area-list button:has-text("Petrosa")')
    await page.locator('.detail h2:has-text("Petrosa")').waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${shots}/${name}-4-plan.png` })
    if (options.isMobile) {
      const box = page.viewportSize()!
      await page.mouse.move(box.width / 2, box.height * 0.3)
      await page.mouse.down()
      await page.mouse.move(box.width / 2 - 60, box.height * 0.24, { steps: 6 })
      await page.mouse.up()
      await page.locator('.panel.tucked').waitFor({ state: 'attached' })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${shots}/${name}-5-tucked.png` })
      await page.click('.rail button:has-text("Details")')
      await page.locator('.detail h2:has-text("Petrosa")').waitFor()
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('the page scrolls sideways')
  } catch (e) {
    problems.push((e as Error).message.split('\n').slice(0, 3).join(' '))
    await page.screenshot({ path: `${shots}/${name}-problem.png` }).catch(() => {})
  }
  return problems.map((p) => `${name}: ${p}`)
}

await mkdir(shots, { recursive: true })
const [full, plain] = await Promise.all([launch(), launch(['--disable-3d-apis'])])
const problems = (await Promise.all([visit('laptop', full, laptop), visit('phone', full, phone), visit('no-webgl', plain, laptop)])).flat()
await Promise.all([full.close(), plain.close()])
if (problems.length) stop(`the site has problems at ${url}\n${problems.join('\n')}\nPictures: ${shots}/`)
console.log(`ok  site works on laptop, phone and without WebGL (${url}); pictures in ${shots}/`)
