/* eslint-disable */ // Spike #23 tooling, not for merge
// Spike #23: drives the spike page in a headless Chromium with Playwright.
//
//   PW_DIR=<dir with playwright-core installed> node spike/drive.mjs <scenario> [query]
//
// Scenarios: render (what the element shows), click (press the wallet button).
// The Link sheet itself is walked with spike/link-session.mjs.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'

const require = createRequire(`${process.env.PW_DIR}/`)
const { chromium } = require('playwright-core')

const [scenario = 'render', query = ''] = process.argv.slice(2)
const base = process.env.STOREFRONT_URL ?? 'http://localhost:3023'
const out = `spike/evidence/${scenario}${query ? '-' + query.replace(/[^a-z0-9]+/gi, '_').slice(0, 60) : ''}`
mkdirSync('spike/evidence', { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', headless: process.env.HEADFUL !== '1' })
const context = await browser.newContext({ locale: 'en-US' })
const page = await context.newPage()
const consoleLines = []
page.on('console', (m) => { if (!m.text().startsWith('[spike]')) consoleLines.push(`${m.type()}: ${m.text()}`) })
page.on('popup', p => consoleLines.push(`popup opened: ${p.url()}`))
context.on('page', p => consoleLines.push(`new page: ${p.url()}`))

await page.goto(`${base}/spike/wallet?${query}`)
await page.waitForFunction(() => (window.__spikeLog ?? []).some(l => /^ece (ready|availablepaymentmethodschange|loaderror)/.test(l.step)), null, { timeout: 60000 })
  .catch(() => consoleLines.push('ece never became ready'))
await page.waitForTimeout(Number(process.env.SETTLE ?? 1500))

const frames = page.frames().map(f => f.url().split('?')[0].split('#')[0])
let result = {}

if (scenario === 'click') {
  const frame = page.frames().find(f => f.url().includes('express-checkout'))
  const buttons = frame ? await frame.locator('[role="button"], button').evaluateAll(els => els.map(e => e.getAttribute('aria-label') || e.textContent?.trim())) : []
  result.buttons = buttons
  if (frame && buttons.length) {
    const popupPromise = context.waitForEvent('page', { timeout: 15000 }).catch(() => null)
    await frame.locator('[role="button"], button').first().click()
    const popup = await popupPromise
    await page.waitForTimeout(4000)
    if (popup) {
      await popup.waitForLoadState().catch(() => {})
      result.popup = popup.url().split('?')[0]
      await popup.screenshot({ path: `${out}-popup.png` }).catch(() => {})
      writeFileSync(`${out}-popup.txt`, await popup.locator('body').innerText().catch(() => ''))
    }
  }
}

result.frames = frames
result.log = await page.evaluate(() => window.__spikeLog)
result.console = consoleLines
await page.screenshot({ path: `${out}.png`, fullPage: true })
writeFileSync(`${out}.json`, JSON.stringify(result, null, 2).replace(/(pi_[A-Za-z0-9]+_secret_)[A-Za-z0-9]+/g, '$1<redacted>'))
console.log(JSON.stringify({ frames: result.frames, buttons: result.buttons, popup: result.popup, console: result.console }, null, 1))
for (const l of result.log ?? []) console.log(`[${l.t}] ${l.step} ${l.detail === undefined ? '' : JSON.stringify(l.detail).slice(0, 600)}`)
if (process.env.HOLD) await page.waitForTimeout(Number(process.env.HOLD))
await browser.close()
