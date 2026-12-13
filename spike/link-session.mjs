/* eslint-disable */ // Spike #23 tooling, not for merge
// Spike #23: keeps one headless Chromium on the spike page and takes steps
// over HTTP, so the Link sheet can be walked one screen at a time.
//
//   PW_DIR=<dir with playwright-core> node spike/link-session.mjs [query]
//   curl -s localhost:39023 -d '[{"click":"wallet"}]'
//
// Steps: {"click":"wallet"} presses the Express Checkout button,
// {"fill":[selector,value]}, {"type":[selector,value]}, {"click":text or css=...},
// {"select":[selector,value]}, {"wait":ms}, {"log":true}, {"eval":"js in page"}.
// Every answer ends with what the sheet shows.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { writeFileSync, mkdirSync } from 'node:fs'

const require = createRequire(`${process.env.PW_DIR}/`)
const { chromium } = require('playwright-core')

const query = process.argv[2] ?? ''
const base = process.env.STOREFRONT_URL ?? 'http://localhost:3023'
const tag = process.env.TAG ?? 'session'
mkdirSync('spike/evidence', { recursive: true })

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true })
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 1000 } })
const page = await context.newPage()
context.setDefaultTimeout(8000)
const consoleLines = []
page.on('console', (m) => { if (!m.text().startsWith('[spike]') && !m.text().includes('[vite]')) consoleLines.push(`${m.type()}: ${m.text()}`) })
const short = (u) => { const x = new URL(u); return x.host + x.pathname }
context.on('requestfailed', r => consoleLines.push(`request failed: ${r.method()} ${short(r.url())} ${r.failure()?.errorText}`))
context.on('response', (r) => { if (r.status() >= 400 && /stripe|link\.com/.test(r.url())) consoleLines.push(`http ${r.status()}: ${r.request().method()} ${short(r.url())}`) })
context.on('page', p => consoleLines.push(`new page: ${new URL(p.url()).pathname}`))
page.on('framenavigated', (f) => { if (f === page.mainFrame()) consoleLines.push(`navigated: ${f.url().split('#')[0]}`) })

await page.goto(`${base}/spike/wallet?${query}`)
await page.waitForFunction(() => (window.__spikeLog ?? []).some(l => l.step.startsWith('ece ready')), null, { timeout: 60000 })

const where = f => f ? new URL(f.url()).pathname : '-'
async function sheet() {
  let fallback = null
  // The Link sheet first, while it shows anything
  const modal = page.frames().find(f => f.url().includes('link-modal'))
  if (modal && await modal.locator('button:visible').filter({ hasNotText: '' }).count().catch(() => 0)) return modal
  for (const f of page.frames()) {
    if (!/js\.stripe\.com|link\.com/.test(f.url()) || f.url().includes('express-checkout')) continue
    if (await f.locator('input:visible').count().catch(() => 0)) return f
    if (!fallback && await f.locator('button:visible').filter({ hasNotText: '' }).count().catch(() => 0)) fallback = f
  }
  return fallback
}
let shot = 0
async function dump() {
  const f = await sheet()
  const text = f ? (await f.locator('body').innerText().catch(() => '')).split('\n').filter(l => !/\(\+\d+\)$/.test(l)).join('\n') : '(no sheet)'
  const controls = f ? await f.locator('input:visible, select:visible, button:visible, [role=button]:visible, [role=radio]:visible').evaluateAll(els => els.map(e => `${e.tagName.toLowerCase()} name=${e.getAttribute('name')} id=${e.id} aria=${e.getAttribute('aria-label')} value=${e.value ?? ''} text=${(e.textContent || '').trim().slice(0, 50)}`)) : []
  const file = `spike/evidence/${tag}-${String(++shot).padStart(2, '0')}.png`
  await page.screenshot({ path: file })
  return `frame ${where(f)} screenshot ${file}\n${text.slice(0, 2500)}\n-- controls:\n${controls.join('\n')}`
}
async function pageLog() {
  const log = await page.evaluate(() => window.__spikeLog)
  writeFileSync(`spike/evidence/${tag}.json`, JSON.stringify({ query, log, console: consoleLines }, null, 2).replace(/(pi_[A-Za-z0-9]+_secret_)[A-Za-z0-9]+/g, '$1<redacted>'))
  return log.map(l => `[${l.t}] ${l.step} ${l.detail === undefined ? '' : JSON.stringify(l.detail).replace(/(pi_[A-Za-z0-9]+_secret_)[A-Za-z0-9]+/g, '$1<redacted>').slice(0, 900)}`).join('\n')
}

async function run(steps) {
  const out = []
  for (const s of steps) {
    if (s.optional) {
      // A step that may not apply, like the CVC Link asks for only sometimes
      try { await run([{ ...s, optional: false, noDump: true }]) } catch (e) { out.push(`optional step skipped: ${String(e).split('\n')[0]}`) }
      continue
    }
    const f = await sheet()
    const loc = sel => sel.startsWith('css=') ? f.locator(sel.slice(4)).first() : f.getByLabel(sel, { exact: false }).first()
    if (s.click === 'wallet') await page.frames().find(x => x.url().includes('express-checkout')).locator('[role="button"], button').first().click()
    else if (s.click) await (s.click.startsWith('css=') ? f.locator(s.click.slice(4)) : f.getByRole('button', { name: s.click, exact: s.exact ?? false })).first().click()
    if (s.fill) await loc(s.fill[0]).fill(s.fill[1])
    if (s.type) await loc(s.type[0]).pressSequentially(s.type[1], { delay: 80 })
    if (s.select) await loc(s.select[0]).selectOption(s.select[1])
    if (s.press) await page.keyboard.press(s.press)
    if (s.text) await f.getByText(s.text, { exact: false }).first().click()
    if (s.wait) await page.waitForTimeout(s.wait)
    if (s.eval) out.push(String(await page.evaluate(s.eval)))
    if (s.log) out.push(await pageLog())
  }
  if (!steps[0]?.noDump) out.push(await dump())
  return out.join('\n\n')
}

createServer((req, res) => {
  let body = ''
  req.on('data', d => body += d).on('end', async () => {
    try {
      if (body === 'quit') { res.end('bye\n' + await pageLog()); await browser.close(); process.exit(0) }
      res.end(await run(JSON.parse(body || '[]')) + '\n\n-- console:\n' + consoleLines.splice(0).join('\n'))
    } catch (e) {
      res.end(`ERROR ${String(e).split('\n').slice(0, 3).join(' ')}\n\n${await dump().catch(() => '')}`)
    }
  })
}).listen(39023, '127.0.0.1', () => console.log('ready on 39023'))
