import { createRequire } from 'node:module'
import { readFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const url = process.env.CAPTURE_URL
const output = resolve(process.env.CAPTURE_DIR || '')
if (!url || !process.env.CAPTURE_DIR) throw new Error('Set CAPTURE_URL and CAPTURE_DIR.')
const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
const require = createRequire(join(runtime, 'package.json'))
const { chromium } = require('playwright')
const config = JSON.parse(readFileSync(join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'))
if (process.platform === 'linux') process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim()
mkdirSync(output, { recursive: true })

const transient = error => Object.assign(error, { exitCode: 75 })
let browser
try {
  browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }).catch(transient)
  for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } }).catch(transient)
    page.setDefaultTimeout(30000)
    const errors = []
    const origin = new URL(url).origin
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => {
      if (response.status() >= 400 && new URL(response.url()).origin === origin) {
        errors.push(`HTTP ${response.status()} loading ${response.url()}`)
      }
    })
    let response
    try {
      response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    } catch (error) {
      throw transient(error)
    }
    if (!response) throw transient(new Error('Navigation completed without an HTTP response.'))
    if (!response.ok()) {
      const temporary = response.status() === 408 || response.status() === 429 || response.status() >= 500
      throw Object.assign(new Error(`Preview returned HTTP ${response.status()}.`), { exitCode: temporary ? 75 : 1 })
    }
    try {
      await page.locator('#app > *').first().waitFor({ state: 'visible', timeout: 30000 })
      await page.waitForFunction(() => document.fonts.status === 'loaded', undefined, { timeout: 15000 })
    } catch (error) {
      if (error.name === 'TimeoutError' && browser.isConnected()) {
        throw new Error(`Application did not render visible content: ${error.message}`)
      }
      throw transient(error)
    }
    const rendered = await page.locator('#app').innerText().catch(error => { throw transient(error) })
    if (rendered.trim().length < 20) throw new Error('Rendered application content is empty or incomplete.')
    if (errors.length) throw new Error(`Application rendering errors: ${errors.join('; ')}`)
    try {
      await page.screenshot({ path: join(output, `final-${name}.png`), fullPage: true, timeout: 30000 })
    } catch (error) {
      if (error.name === 'TimeoutError' || !browser.isConnected()) throw transient(error)
      throw error
    }
    await page.close().catch(error => { throw transient(error) })
    console.log(`Saved ${join(output, `final-${name}.png`)}`)
  }
} catch (error) {
  console.error(error)
  process.exitCode = error.exitCode || 1
} finally {
  if (browser) {
    try { await browser.close() }
    catch (error) { console.error(error); process.exitCode ||= 75 }
  }
}
