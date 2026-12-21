// Isolated, first-party end-to-end tests. The Python QA runner supplies disposable storage.
import { chromium, expect } from '@playwright/test'
import { writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
const [mode, folder] = process.argv.slice(2)
const demo = Boolean(process.env.ROSHAN_DEMO_URL)
const url = process.env.ROSHAN_DEMO_URL || 'http://127.0.0.1:8766/'
if (demo && url !== 'http://127.0.0.1:8767/' && !/^https:\/\/roshan-ai-operations-suite[a-z0-9-]*\.onrender\.com\/$/.test(url))
  throw new Error('Unexpected demo address')

const browser = await chromium.launch({
  headless: true,
  channel: process.env.ROSHAN_BROWSER || 'msedge',
  args: [
    '--enable-unsafe-swiftshader',
    '--enable-webgl',
    '--use-angle=swiftshader',
    '--no-first-run',
    '--disable-background-networking',
  ],
})
const problems = [],
  notes = [],
  captures = []
const record = (...args) => {
  console.log(...args)
  notes.push(args)
}
const watch = (page) => {
  page.setDefaultTimeout(45000)
  page.on('pageerror', (e) => problems.push('JS ' + e.message))
  page.on('console', (m) => {
    if (
      m.type() === 'error' ||
      (m.type() === 'warning' && !/GPU stall|ReadPixels|SwiftShader|deprecated/i.test(m.text()))
    )
      problems.push(m.type() + ' ' + m.text().slice(0, 260))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push('HTTP ' + r.status() + ' ' + r.url())
  })
  page.on('requestfailed', (r) => {
    if (!r.failure()?.errorText.includes('ABORTED')) problems.push('Network ' + r.url())
  })
}
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
const p = await context.newPage()
watch(p)
const button = (name, page = p) => page.getByRole('button', { name, exact: true })
const link = (name, page = p) => page.getByRole('link', { name, exact: true })
const text = (s, page = p) => page.getByText(s, { exact: true }).filter({ visible: true }).first()
const shown = async (locator) => {
  await locator.waitFor({ state: 'visible' })
}
const shot = async (name, page = p) => {
  await page.waitForTimeout(350)
  await page.screenshot({ path: join(folder, name + '.png'), animations: 'disabled', timeout: 35000 })
  captures.push(name)
}
async function layout(page, name) {
  const info = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const clipped = [
      ...document.querySelectorAll(
        'h1,h2,.navtools,nav a,.task,button,input,select,textarea,summary,.card',
      ),
    ]
      .filter((el) => {
        const box = el.getBoundingClientRect()
        return box.width > 0 && !el.closest('.scroll') && (box.left < -2 || box.right > width + 2)
      })
      .map((el) => el.tagName + ' ' + el.textContent.slice(0, 22))
    const pins = [...document.querySelectorAll('.pin')]
      .filter((v) => getComputedStyle(v).visibility === 'visible')
      .map((v) => v.getBoundingClientRect())
    const overlaps = pins.filter((a, i) =>
      pins
        .slice(i + 1)
        .some(
          (b) =>
            Math.min(a.right, b.right) > Math.max(a.left, b.left) + 3 &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 3,
        ),
    ).length
    return {
      width,
      scroll: document.documentElement.scrollWidth,
      clipped,
      overlaps,
      images: [...document.images].filter((v) => v.complete && !v.naturalWidth).length,
    }
  })
  record('layout', name, info)
  if (info.clipped.length || info.width + 1 < info.scroll || info.overlaps || info.images)
    problems.push(name + ' overflow or overlap')
}
async function download(label, fragment) {
  const waiting = p.waitForEvent('download')
  await button(label).click()
  const f = await waiting,
    body = await readFile(await f.path(), 'utf8')
  expect(body).toContain(fragment)
  record('download', f.suggestedFilename(), body.length)
}
async function go(name, page = p) {
  const menu = button('Menu', page)
  if (await menu.isVisible()) await menu.click()
  await link(name, page).click()
}
async function run(title, fn) {
  try {
    await fn()
    record('PASS', title)
  } catch (e) {
    problems.push(title + ' ' + String(e).slice(0, 600))
    console.log('FAILED', title, String(e).slice(0, 450))
    await shot('review-' + title, p).catch(() => {})
    await p.keyboard.press('Escape').catch(()=>{})
  }
}
try {
  const start = Date.now()
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  await shown(text('Check my stock'))
  if (demo) await expect(p.locator('html')).toHaveAttribute('data-demo','public')
  record('home tasks visible ms', Date.now() - start)
  if (['all', 'motion'].includes(mode)) {
    await run('briefing-and-questions', async()=>{
      await shown(button('Show me what to do'))
      await shot('brief')
      await button('Show me what to do').click()
      await expect(p.locator('.priority').first()).toContainText('RM-010')
      await expect(p.locator('.priority')).toHaveCount(6)
      await shot('priorities')
      await button('Close').click()
      const send=async(q,expected)=>{
        await p.getByLabel('Ask Roshan AI',{exact:true}).fill(q)
        await button('Send question').click()
        await expect(p.locator('.questionBubble').last()).toHaveText(q,{timeout:15000})
        await expect(p.locator('.reply').last()).toContainText(expected)
      }
      await send('Which product needs attention?','RM-010')
      await send('Why?','621')
      await send('Should we buy more?','RM-010')
      await send('Did sales go up or down in November?','24,853.95')
      await expect(p.locator('.tinyBars').last().locator('strong')).toHaveCount(2)
      await p.locator('.concierge').evaluate(el=>el.scrollIntoView({block:'center'}))
      await shot('assistant')
      await button('New chat').click()
      await send('Who approves a purchase order for RM 6,000?','Operations Manager')
      await p.locator('.reply summary').click()
      await expect(p.locator('.reply')).toContainText('Paragraph 8')
      await button('New chat').click()
      await p.keyboard.press('Control+k')
      await expect(p.getByRole('dialog').getByLabel('Ask Roshan AI')).toBeFocused()
      await p.keyboard.press('Escape')
      await button('Switch theme').click()
      await p.evaluate(()=>scrollTo(0,0))
      await shot('brief-night')
      await button('Switch theme').click()
    })
    await run('stock-movement', async () => {
      const current = p.getByTestId('balance').filter({ visible: true })
      const amount = p.getByLabel('Units to move')
      await expect(current).toHaveText('198')
      expect(await p.getByLabel('Choose product').locator('option').count()).toBe(20)
      await shot('00-welcome')
      await button('Preview delivery').click()
      await p.waitForTimeout(1670)
      await button('Pause').click()
      await shot('00-carry')
      await button('Continue').click()
      await shown(button('Replay'))
      await expect(current).toHaveText('1,448')
      await shown(text('RM 6,298.80'))
      await shot('00-arrival')
      await button('Reset preview').click()
      await button('Take out').click()
      for (const value of ['', '0', '-1', '2.5', '199']) {
        await amount.fill(value)
        expect(await button('Preview removal').isDisabled()).toBe(true)
      }
      await amount.fill('48')
      await button('Preview removal').click()
      await shown(button('Replay'))
      await expect(current).toHaveText('150')
      await shown(text('RM 652.50'))
      await p.getByLabel('Preview progress').press('Home')
      await expect(current).toHaveText('198')
      await amount.fill('198')
      await p.getByLabel('Preview progress').press('End')
      await expect(current).toHaveText('0')
      await p.getByLabel('Choose product').selectOption('RM-014')
      await expect(current).toHaveText('19')
      await amount.fill('1000000')
      expect(await button('Preview delivery').isDisabled()).toBe(true)
      await amount.fill('5')
      await p.getByLabel('Preview progress').press('End')
      await expect(current).toHaveText('24')
      await p.getByLabel('Choose product').selectOption('RM-005')
      await expect(current).toHaveText('198')
      await button('Switch theme').click()
      await shot('00-dark')
      await button('Switch theme').click()
    })
    await run('money-motion', async () => {
      await button('Money').click()
      const initial = p.getByLabel('Start with (RM)'),
        quantity = p.getByLabel('Amount (RM)')
      await initial.fill('18.99')
      await quantity.fill('31.02')
      await button('Move money in').click()
      await shown(button('Use result'))
      await expect(p.getByTestId('amount')).toHaveText('RM 50.01')
      await shot('00-money')
      await button('Use result').click()
      await button('Take out').click()
      for (const value of ['55', '123.456', '-10', '0', 'hello']) {
        await quantity.fill(value)
        expect(await button('Move money out').isDisabled()).toBe(true)
      }
      await quantity.fill('50')
      await button('Move money out').click()
      await shown(button('Use result'))
      await expect(p.getByTestId('amount')).toHaveText('RM 0.01')
      await button('Reset money').click()
      await expect(p.getByTestId('amount')).toHaveText('RM 0.00')
      await p.setViewportSize({ width: 360, height: 800 })
      await layout(p, 'money phone')
      await p.setViewportSize({ width: 1440, height: 900 })
    })
    await run('sales-motion', async () => {
      await button('Sales').click()
      await expect(p.getByTestId('revenue')).toHaveText('RM 2,332,824.84')
      await button('July 2026').click()
      await expect(p.getByTestId('revenue')).toHaveText('RM 785,098.15')
      await shot('00-sales')
      await button('November 2026').click()
      await button('Play sales').click()
      await button('Pause').click()
      await expect(p.getByTestId('revenue')).toHaveText('RM 362,883.77')
      await button('Continue').click()
      await shown(button('Play sales'))
      await expect(p.getByTestId('revenue')).toHaveText('RM 2,332,824.84')
      await p.setViewportSize({ width: 390, height: 844 })
      await layout(p, 'sales phone')
      await shot('00-sales-phone')
      await p.setViewportSize({ width: 1440, height: 900 })
      await button('Inventory').click()
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await button('Show result').click()
      await expect(p.getByTestId('balance')).toHaveText('1,448')
      await button('Sales').click()
      await button('Next month').click()
      await expect(p.getByTestId('revenue')).toHaveText('RM 362,883.77')
      await p.emulateMedia({ reducedMotion: 'no-preference' })
      await button('Inventory').click()
    })
  }
  if (['visual', 'all'].includes(mode)) {
    await run('campus', async () => {
      await link('Explore campus').click()
      await button('3D').click()
      await shown(p.locator('.panorama.ready canvas'))
      const pin = p.locator('.panorama .pin')
      await shown(pin)
      await p.waitForTimeout(650)
      record('visible labels', await p.locator('.pin:visible').count())
      await layout(p, 'campus')
      await shot('01-campus')
      await button('Follow lorry').click()
      await expect(p.locator('.routeCargo')).toContainText('1,250',{timeout:14000})
      await p.waitForTimeout(3200)
      await button('Pause ride').click()
      await shot('01-ride')
      await button('Switch theme').click()
      await p.waitForTimeout(1800)
      await button('Continue').click()
      await p.waitForTimeout(2000)
      await shot('01-night-drive')
      await button('Exit ride').click()
      await button('Explore Warehouse').click()
      await button('Switch theme').click()
      // Wait for the camera to finish leaving the lorry before sampling.
      // A fixed delay can expire between frames with software WebGL.
      const stableX = async () => {
        await p.waitForFunction(() => {
          const pin = document.querySelector('.panorama.ready .pin[href="#inventory"]')
          if (!pin || getComputedStyle(pin).opacity !== '1') return false
          const xs = window.roshanPinXs ??= []
          xs.push(pin.getBoundingClientRect().x)
          if (xs.length > 6) xs.shift()
          return xs.length === 6 && Math.max(...xs) - Math.min(...xs) < 0.25
        }, undefined, { timeout: 45000 })
        await p.evaluate(() => { delete window.roshanPinXs })
        return (await pin.boundingBox()).x
      }
      const x = await stableX()
      await button('Zoom in').click()
      const distance = async () => Math.abs((await pin.boundingBox()).x - x)
      await expect.poll(distance, { timeout: 25000 }).toBeGreaterThan(2)
      record('zoom movement px', await distance())
      await button('Zoom out').click()
      const rect = await p.locator('canvas').boundingBox()
      await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height * 0.8)
      await p.mouse.down()
      await p.mouse.move(rect.x + rect.width * 0.62, rect.y + rect.height * 0.75, { steps: 4 })
      await p.mouse.up()
      await button('Reset view').click()
      await expect.poll(distance, { timeout: 25000 }).toBeLessThan(4)
      expect(Math.abs(await stableX() - x)).toBeLessThan(4)
      await button('Next stop').click()
      await shown(p.getByRole('heading', { name: /See the story/ }))
      await p.waitForTimeout(2800)
      await shot('01-office')
      await button('Explore Freight terminal').click()
      await shown(p.getByRole('heading', { name: /From problem/ }))
      await p.waitForTimeout(3400)
      await shot('01-harbour')
      await button('Play tour').click()
      await shown(button('Pause tour'))
      await button('Pause tour').click()
      await button('Explore Warehouse').click()
      await p.waitForTimeout(1700)
      await shown(p.locator('.panorama.ready .pin[href="#inventory"]'))
      await pin.click()
      await button('Explore shelves').click()
      const bin = p.locator('.racks .pin').filter({ hasText: 'RM-005' })
      await p.locator('.racks').scrollIntoViewIfNeeded()
      await shown(bin)
      await p.getByLabel('Scenario product').selectOption('RM-005')
      await expect(p.locator('.scenario')).toContainText('1,250')
      await button('Inspection').click()
      await expect(p.locator('.scenario')).toContainText('Quality Supervisor')
      await button('Purchase').click()
      await expect(p.locator('.scenario')).toContainText('5,032.00')
      await p.getByRole('group',{name:'Warehouse scenarios'}).getByText('Low stock').click()
      await expect(p.locator('.scenario')).toContainText('26 Dec 2026')
      await expect(p.locator('.racks .chosenBin')).toContainText('RM-005')
      await p.locator('.scenario').evaluate(el=>el.scrollIntoView({block:'start'}))
      await p.evaluate(()=>scrollBy(0,-95))
      await shot('warehouse-scenario')
      await p.locator('.racks').evaluate((el) => {
        el.scrollIntoView({ block: 'center' })
        scrollBy(0, -55)
      })
      await layout(p, 'racks')
      await shot('02-shelves')
      await button('2D').click()
      await expect(p.locator('.bins .chosenBin')).toContainText('RM-005')
      await button('3D').click()
      await p.locator('.racks').scrollIntoViewIfNeeded()
      await shown(bin)
      await bin.click()
      await shown(button('Download inventory'))
      await shown(p.locator('.chart svg').first())
      await button('Open Roshan AI').click()
      const modal=p.getByRole('dialog')
      await modal.getByLabel('Ask Roshan AI').fill('Should we buy more RM-005 today?')
      await modal.getByLabel('Ask Roshan AI').press('Enter')
      await modal.getByText('Prepare a five-step review').click()
      await expect(p.getByLabel('Business problem')).toHaveValue(/RM-005/)
      await button('Open Roshan AI').click()
      await modal.getByText('New chat').click()
      await p.keyboard.press('Escape')
      await go('Home')
    })
    await run('preferences', async () => {
      await go('Home')
      await link('Explore campus').click()
      await button('2D').click()
      await button('Switch theme').click()
      await shown(p.locator('html:not(.light) .map2 img'))
      await shot('03-home-night')
      await button('Switch theme').click()
      await shown(p.locator('html.light .map2 img'))
      await shot('03-home-light')
      await button('Settings').click()
      await p.getByLabel('Reduce motion').check()
      await button('Done').click()
      await shown(p.locator('html.quiet'))
      await button('Demo').click()
      await p.getByRole('link', { name: /Next · Stock/ }).click()
      await shown(text('2 of 20 products'))
      await button('End demo').click()
      await go('Home')
      await button('Help me choose').click()
      await shot('03-choose')
      await p.getByLabel('Describe your goal').fill('sales chart')
      await p.getByRole('dialog').getByRole('link').click()
      await shown(button('Analyse data'))
      await go('Home')
    })
    const noGL = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      reducedMotion: 'reduce',
    })
    await noGL.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (k, ...a) {
        return k === 'webgl2' ? null : get.call(this, k, ...a)
      }
    })
    const tab = await noGL.newPage()
    watch(tab)
    await run('no-WebGL', async () => {
      await tab.goto(url + '#home/explore')
      await shown(tab.locator('.quiet .map2'))
      await button('3D', tab).click()
      await button('Use 2D', tab).click()
      await shown(tab.locator('.map2'))
      await tab.reload()
      await shown(tab.locator('.quiet .map2'))
      await tab.keyboard.press('Tab')
      expect(await tab.evaluate(() => document.activeElement.textContent)).toBe('Skip to main content')
      await tab.keyboard.press('Enter')
      expect(await tab.evaluate(() => document.activeElement.tagName)).toBe('MAIN')
    })
    await noGL.close()
  }
  async function freshHome() {
    await p.goto(url + '#home')
    await p.reload()
    await shown(text('Check my stock'))
  }
  if (mode === 'all') await freshHome()
  if (['journeys', 'all'].includes(mode)) await journeys()
  if (mode === 'all') await freshHome()
  if (['responsive', 'all'].includes(mode)) await responsive()
} finally {
  await browser.close()
  await writeFile(join(folder, mode + '.json'), JSON.stringify({ notes, problems, captures }, null, 2))
  console.log('Problems', problems)
  if (problems.length) process.exitCode = 1
}
async function journeys() {
  await run('inventory', async () => {
    await button('Company snapshot').click()
    await link('Review low stock products').click()
    await shown(text('2 of 20 products'))
    await shot('04-inventory')
    await download('Download inventory', 'RM-005')
    await p.getByRole('link', { name: /RM-005/ }).click()
    await shown(p.getByRole('heading', { name: /Consider requesting|Keep watching/ }))
    await shown(p.locator('.mini .warehouse'))
    await button('Stock terms').click()
    await expect(p.getByRole('dialog')).toContainText('Safety stock')
    await button('Close').click()
    await p.locator('.timeline').getByText(/Delivery \+1,250/).click()
    await expect(p.locator('.timeline')).toContainText('198 opening + 1,250')
    await p.getByLabel('Forecast day').press('End')
    await expect(p.getByLabel('Forecast day')).toHaveValue('30')
    await p.locator('.timeline').getByText(/Request 1,150/).click()
    await expect(p.getByLabel('Forecast day')).toHaveValue('6')
    await p.locator('.timeline').evaluate(el=>el.scrollIntoView({block:'center'}))
    await shot('timeline')
    await text('Why this order size?').click()
    await shown(p.getByText(/Stock on hold is excluded/))
    await button('All history').click()
    await text('View chart data').click()
    await shown(text('2026-06-01'))
    await text('View chart data').click()
    await text('How reliable is the forecast?').click()
    await p.locator('.chart:visible').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot('05-forecast')
    await p.getByRole('link', { name: /Explore sales/ }).click()
    await shown(button('Analyse data'))
    expect(await p.getByLabel('Keep only').inputValue()).toBe('RM-005')
    await button('Analyse data').click()
    await shown(p.getByText(/183 rows ·/))
    await button('Open Roshan AI').click()
    const dialog=p.getByRole('dialog')
    await dialog.getByRole('checkbox').check()
    await dialog.getByLabel('Ask Roshan AI').fill('How many units sold in July?')
    await dialog.getByLabel('Ask Roshan AI').press('Enter')
    await expect(dialog.locator('.reply')).toContainText('3,168',{timeout:15000})
    await dialog.getByRole('checkbox').uncheck()
    await button('Close').click()
  })
  await run('analytics', async () => {
    await go('Data')
    await button('Demand & sales').click()
    await button('Analyse data').click()
    await shown(text('RM 2,332,824.84'))
    await shown(p.locator('.chart:visible .recharts-line-curve').first())
    await p.waitForTimeout(1200)
    await shot('06-analysis')
    await button('Watch monthly sales').click()
    await expect(p.locator('.inlineSales').getByTestId('revenue')).toHaveText('RM 2,332,824.84')
    await button('Close sales playback').click()
    await button('Bar').click()
    await shown(p.locator('.chart:visible .recharts-bar-rectangle').first())
    await p.locator('.chart:visible .recharts-bar-rectangle path').first().click()
    await shown(p.locator('.hint[role=status]:visible'))
    await button('Distribution').click()
    await shown(text('Rows per range'))
    await button('Which product sold the most?').click()
    await shown(p.getByText(/RM-009 sold the most units/))
    if (demo) {
      await expect(p.locator('input[type=file]')).toHaveCount(0)
      await download('Download report', '2,332,824.84')
      return
    }
    const file = p.locator('input[type=file][accept*="csv"]')
    await file.setInputFiles({ name: 'no.exe', mimeType: 'text/plain', buffer: Buffer.from('x') })
    await shown(p.getByText(/Choose one of these formats/))
    await file.setInputFiles({
      name: 'Branches.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Branch,Revenue,Cost\nNorth,100,25\nSouth,120,45\nSouth,120,45\nX,,'),
    })
    await shown(text('Branches.csv'))
    await button('Analyse data').click()
    await shown(text('2 missing cells'))
    await shown(p.getByText(/1 duplicate row/).first())
    await shown(p.getByText(/225 across 3 complete rows/))
    await button('Bar').click()
    await text('View chart data').click()
    await shown(text('240'))
    await download('Download report', 'Branches.csv')
  })
  await run('knowledge', async () => {
    await go('Documents')
    await button('Who approves purchase orders above RM 5,000?').click()
    await shown(p.getByText(/View source · procurement/))
    await p.getByText(/View source · procurement/).click()
    await shot('07-documents')
    await button('New conversation').click()
    if (demo) {
      await expect(p.locator('input[type=file]')).toHaveCount(0)
      await p.getByLabel('Company question').fill('Who approves overtime pay?')
      await button('Ask').last().click()
      await shown(text('No answer found'))
      return
    }
    const file = p.locator('input[type=file][accept*="pdf"]')
    await file.setInputFiles({
      name: 'Parking.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Welcome\n\nBicycles belong in the west rack.'),
    })
    await shown(text('Parking.txt'))
    await p.getByLabel('Company question').fill('Where do bicycles belong?')
    await button('Ask').last().click()
    await p.getByText(/View source · Parking/).click()
    await shown(
      p
        .locator('details[open]')
        .getByText(/west rack/)
        .first(),
    )
    await button('Preview').last().click()
    await button('Close').click()
    await button('Remove').click()
    await button('Confirm removal').click()
    await shown(p.getByText('Removed from this PC'))
    await p.getByLabel('Company question').fill('Who approves overtime pay?')
    await button('Ask').last().click()
    await shown(text('No answer found'))
  })
  await run('workflow', async () => {
    await go('Assistant')
    await button('Purchase planning').click()
    await shown(text('Action plan'))
    await shown(p.getByRole('heading', { name: /Request 2,567 units for RM 41,094.50/ }).first())
    await p
      .getByRole('heading', { name: 'Action plan' })
      .evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await shot('08-workflow')
    await p.evaluate(() => scrollTo(0, 0))
    await shot('08-checks')
    await text('Execution history').click()
    await shown(
      p
        .getByText(/5 · Complete/)
        .filter({ visible: true })
        .first(),
    )
    await download('Download report', '41,094.50')
    await p.getByLabel('Business problem').fill('What is our payroll?')
    await button('Run checks').click()
    await shown(
      p
        .getByRole('alert')
        .filter({ hasText: /cannot establish/ })
        .first(),
    )
  })
  await run('manual-lab', async () => {
    await go('Compare')
    await shown(text('Compare AI models'))
    await shown(text('Verified comparison'))
    if (demo) {
      const area = p.getByTestId('verified-pair')
      await expect(area.getByText('4 / 4 correct', { exact: true })).toHaveCount(2)
      await button('Original replies').click()
      await expect(area.getByTestId('original-answer')).toHaveCount(2)
      await download('Download report', '8,119')
    }
    await button('Manual testing').click()
    await text('Reference answer · four accuracy points').click()
    await shown(p.getByText(/The count matches the expected balance/))
    await text('Reference answer · four accuracy points').click()
    await shown(p.getByText(/Comparison pending/))
    await shot('09-benchmark')
    await button('Choose models').click()
    await p.getByRole('dialog').locator('textarea').fill('ChatGPT\nGemini')
    await button('Save test').click()
    await shown(p.getByText(demo ? 'Saved for this session' : 'Saved on this PC'))
    const answer = p.getByLabel('Actual answer').first()
    if (demo) {
      await expect(answer).toHaveValue('')
      const pair = JSON.parse(await readFile('../backend/warehouse_pair.json', 'utf8'))
      await answer.fill(pair.chatgpt)
      await button('Save answer').first().click()
      await shown(text('Saved draft'))
    }
    if ((await answer.inputValue()).length === 690) {
      await shown(text('Saved draft'))
      await download('Download report', '8,119')
      await button('Save answer').first().click()
      await shown(text('Saved draft'))
      await button('Remove').first().click()
      await button('Confirm removal').click()
      await shown(text('Answer removed'))
      expect(await button('Download report').isDisabled()).toBe(true)
    } else record('draft test not run')
    await button('New test').click()
    await p.getByLabel('Test name').fill('Empty QA comparison')
    await button('Save test').click()
    await shown(p.getByText(demo ? 'Saved for this session' : 'Saved on this PC'))
    await p.getByLabel('Topic').selectOption('Procurement')
    await shown(p.getByText(/Comparison pending/))
  })
}
async function responsive() {
  const pages = [
    ['Home', 'Check my stock'],
    ['Stock', 'Find a product'],
    ['Data', 'Analyse data'],
    ['Documents', 'Document library'],
    ['Assistant', 'Check progress'],
    ['Compare', 'Verified comparison'],
  ]
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    for (const [name, marker] of pages) {
      await go(name)
      await shown(text(marker))
      await p.waitForTimeout(250)
      await layout(p, name + ' ' + width)
      if (width === 390 || name === 'Home') await shot(name + '-' + width)
    }
  }
}
