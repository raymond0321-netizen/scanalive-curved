// End-to-end test with a fake camera (headless Chromium + the AR engine).
// Usage (from the project root, with `npm run serve` running on :8080):
//   mkdir -p test/out && python3 test/render_bottle.py assets/sample-label.jpg test/out/bottle.y4m
//   node test/e2e-fake-camera.cjs test/out
// Prints active=sample-bottle once the curved target is tracked; screenshots go to test/out/.
// The getUserMedia shim only exists because the desktop fake camera has no "environment"
// facing mode; real phones do.
const {chromium, devices} = require('playwright')
const T = process.argv[2]
;(async () => {
  const browser = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${T}/bottle.y4m`,
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const ctx = await browser.newContext({...devices['Pixel 7'], permissions: ['camera']})
  await ctx.addInitScript(() => {
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    const strip = (v) => { if (v && typeof v === 'object') { for (const k of Object.keys(v)) { const x = v[k]; if (x && typeof x === 'object' && 'exact' in x && k === 'facingMode') v[k] = x.exact; else strip(x) } } return v }
    navigator.mediaDevices.getUserMedia = (c) => orig(strip(JSON.parse(JSON.stringify(c))))
  })
  const page = await ctx.newPage()
  const logs = []
  page.on('console', m => /performance warning|GL Driver/.test(m.text()) || logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', e => logs.push(`[pageerror] ${e.stack}`))
  page.on('response', r => { if (r.status() >= 400) logs.push('[http ' + r.status() + '] ' + r.url()); if (/image-targets/.test(r.url())) logs.push('[req] ' + r.status() + ' ' + r.url()) })
  page.on('requestfailed', r => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`))
  await page.exposeFunction('__log', (m) => logs.push('[evt] ' + m))
  await ctx.addInitScript(() => {
    for (const ev of ['xrimageloading','xrimagescanning','xrimagefound','xrimagelost']) {
      window.addEventListener('DOMContentLoaded', () => {
        const iv = setInterval(() => { const s = document.querySelector('a-scene'); if (!s) return; clearInterval(iv)
          s.addEventListener(ev, (e) => window.__log(ev + ' ' + JSON.stringify(e.detail).slice(0, 400))) }, 50)
      })
    }
  })
  await page.goto('http://localhost:8080/?debug', {waitUntil: 'load'})
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(5000)
    const dbg = await page.evaluate(() => document.getElementById('debug')?.textContent)
    console.log(`t=${(i+1)*5}s debug=${dbg}`)
    await page.screenshot({path: `${T}/shot${i}.png`})
  }
  console.log(logs.slice(0, 60).join('\n'))
  await browser.close()
})()
