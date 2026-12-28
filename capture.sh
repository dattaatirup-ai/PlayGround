#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CAPTURE_URL="${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
CAPTURE_DIR="${CAPTURE_DIR:?Set CAPTURE_DIR to an evidence directory}"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
CAPTURE_RUNNER="$CAPTURE_DIR/.capture-runner.mjs"
/usr/bin/time -p tee "$CAPTURE_RUNNER" >/dev/null <<'NODE'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const started = Date.now()
function timed(label, fn) {
  const begin = Date.now()
  try { return fn() } finally { console.log(`timing ${label}: real ${((Date.now() - begin) / 1000).toFixed(3)}s`) }
}
async function timedAsync(label, fn) {
  const begin = Date.now()
  try { return await fn() } finally { console.log(`timing ${label}: real ${((Date.now() - begin) / 1000).toFixed(3)}s`) }
}
const url = process.env.CAPTURE_URL
const out = process.env.CAPTURE_DIR
const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
let browser
let exitCode = 0
try {
  const require = createRequire(join(runtime, 'package.json'))
  const { chromium } = timed('load Playwright', () => require('playwright'))
  const configPath = join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json')
  const config = timed('load browser config', () => JSON.parse(readFileSync(configPath, 'utf8')))
  if (process.platform === 'linux') {
    try { process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim() } catch {}
  }
  browser = await timedAsync('launch browser', () => chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }))
  for (const [name, width, height] of [['desktop', 1280, 900], ['mobile', 390, 844]]) {
    const page = await timedAsync(`open ${name} page`, () => browser.newPage({ viewport: { width, height }, isMobile: name === 'mobile', hasTouch: name === 'mobile' }))
    page.setDefaultTimeout(30000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let response
    try {
      response = await timedAsync(`navigate ${name}`, () => page.goto(url, { waitUntil: 'load', timeout: 45000 }))
    } catch (error) {
      const infra = error.name === 'TimeoutError' || /net::ERR_|ECONN|socket|navigation.*failed/i.test(error.message)
      error.exitCode = infra ? 75 : 1
      throw error
    }
    if (!response?.ok()) {
      const status = response?.status()
      const error = new Error(`Preview navigation returned HTTP ${status ?? 'no response'} (${url})`)
      error.exitCode = !status || status === 408 || status === 429 || status >= 500 ? 75 : 1
      throw error
    }
    await timedAsync(`wait rendered ${name}`, async () => {
      await page.locator('body').waitFor({ state: 'visible' })
      await page.waitForFunction(() => {
        const canvas = document.querySelector('canvas')
        if (!canvas || canvas.width < 2 || canvas.height < 2) return false
        const ctx = canvas.getContext('2d')
        if (!ctx) return false
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        for (let i = 0; i < data.length; i += Math.max(4, Math.floor(data.length / 2000 / 4) * 4)) {
          if (data[i + 3] !== 0) return true
        }
        return false
      }, null, { timeout: 15000 })
      await page.waitForTimeout(900)
    })
    if (errors.length) throw Object.assign(new Error(`JavaScript rendering error on ${name}: ${errors.join('; ')}`), { exitCode: 1 })
    await timedAsync(`save ${name} screenshot`, () => page.screenshot({ path: join(out, `final-${name}.png`), timeout: 30000 }))
    await timedAsync(`close ${name} page`, () => page.close())
  }
} catch (error) {
  console.error(error)
  exitCode = error.exitCode || (error.code === 'MODULE_NOT_FOUND' || error.name === 'TimeoutError' ? 75 : 1)
} finally {
  if (browser) {
    try { await timedAsync('close browser', () => browser.close()) }
    catch (error) { console.error(error); exitCode ||= 75 }
  }
  console.log(`timing total: real ${((Date.now() - started) / 1000).toFixed(3)}s`)
}
process.exitCode = exitCode
NODE
/usr/bin/time -p node "$CAPTURE_RUNNER"
