// Headless check: node tests/shots.cjs [out dir]. Needs `npm run build` and `npx vite preview --port 4179`.
const { chromium, devices } = require('playwright')
const out = process.argv[2] || 'shots', url = process.env.URL || 'http://localhost:4179/'
require('fs').mkdirSync(out, { recursive: true })
const wait = p => p.waitForTimeout(+process.env.SETTLE || 2500)
async function run(b, name, opts, steps) {
  const c = await b.newContext({ ...opts, colorScheme: 'dark' }), p = await c.newPage(), errs = []; p.setDefaultTimeout(20000)
  p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(String(e)))
  const t = Date.now(); await p.goto(url); await wait(p)
  await p.screenshot({ path: `${out}/${name}-1.png` })
  try { await steps(p, async n => { await wait(p); await p.screenshot({ path: `${out}/${name}-${n}.png` }) }) } catch (e) { errs.push('STEP ' + e.message.slice(0, 400)) }
  console.log(name, Date.now() - t, 'ms', errs.length ? [...new Set(errs)].slice(0, 6) : 'no errors'); await c.close()
}
// The dialog must be on top, not only in the page.
const seen = async p => { if (!await p.evaluate(() => { const d = document.querySelector('[role=dialog]'), r = d.getBoundingClientRect(); return d.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })) throw new Error('dialog is hidden') }
module.exports = { run, wait }
const scenes = {
  // Tap data on the section, then drag the section by its grip; both must have an effect.
  interact: [{ viewport: { width: 1000, height: 700 } }, async (p, s) => {
    await p.getByRole('radio', { name: 'Sections' }).click()
    const label = () => p.getByText(/km NZTM/).first().textContent(), before = await label()
    let hit = null
    for (const [x, y] of [[640, 330], [680, 340], [620, 300], [700, 370]]) { await p.mouse.click(x, y); await p.waitForTimeout(700); if (await p.getByRole('dialog').count()) { hit = await p.getByRole('dialog').innerText(); break } }
    if (!hit) throw new Error('tapping data opened nothing')
    console.log('tap:', hit.split('\n').filter(Boolean).slice(0, 3).join(' | ')); await s('tap'); await seen(p)
    await p.getByRole('button', { name: 'Close', exact: true }).click(); await p.waitForTimeout(500)
    const g = await p.evaluate(() => window.__grip); if (!g) throw new Error('no grip')
    await p.mouse.move(g[0], g[1]); await p.mouse.down(); await p.mouse.move(g[0] + 10, g[1] + 60, { steps: 6 }); await p.mouse.up(); await wait(p)
    const after = await label(); console.log('drag:', before, '->', after); if (before === after) throw new Error('drag did nothing'); await s('dragged')
  }],
  desk: [{ viewport: { width: 1400, height: 860 } }, async (p, s) => {
    await p.getByRole('radio', { name: 'Sections' }).click(); await p.getByRole('button', { name: 'East–west' }).click(); await s('profile')
    await p.getByRole('button', { name: 'Switch between' }).click(); await s('light')
  }],
  local: [{ viewport: { width: 1400, height: 860 } }, async (p, s) => {
    await p.getByRole('button', { name: 'Zoom to Pukekohe' }).click(); await wait(p); await s('pukekohe')
    await p.getByRole('radio', { name: 'Sections' }).click(); await p.getByRole('button', { name: 'East–west' }).click(); await s('pukekohe-profile')
  }],
  phone: [{ ...devices['iPhone 13'], defaultBrowserType: undefined }, async (p, s) => {
    await p.getByRole('button', { name: 'Layers' }).tap(); await s('layers')
    await p.getByRole('button', { name: 'About Fault' }).tap(); await s('info'); await seen(p)
    await p.getByRole('button', { name: 'Close', exact: true }).tap(); await p.getByRole('button', { name: 'Legend', exact: true }).tap(); await s('legend')
    await p.getByRole('button', { name: 'Sections', exact: true }).tap(); await p.getByRole('button', { name: 'Draw' }).tap()
    await p.mouse.move(120, 420); await p.mouse.down(); await p.mouse.move(200, 380, { steps: 5 }); await p.mouse.move(290, 330, { steps: 5 }); await p.mouse.up(); await s('drawn')
    await p.getByRole('button', { name: 'Switch between' }).tap(); await s('light')
  }],
  // Switch the simulation on, play it, then jump to a large earthquake and tap a fault.
  time: [{ viewport: { width: 1400, height: 860 } }, async (p, s) => {
    await p.getByRole('switch', { name: 'Show Simulated earthquakes' }).click(); const year = async () => +(await p.getByText(/^Model year/).textContent()).replace(/\D/g, '')
    if (await p.getByRole('switch', { name: 'Show Fault surfaces' }).isChecked()) throw new Error('both fault layers are on')
    await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(p); const a = await year(); await wait(p); const b = await year(); console.log('play:', a, '->', b); if (b <= a) throw new Error('time did not move')
    await p.getByRole('button', { name: 'Pause' }).click(); await s('played')
    await p.getByRole('button', { name: 'Go to the next' }).click(); await wait(p); console.log('jump:', await p.getByText(/^Last large quake/).textContent()); await s('m8')
    let hit = null
    for (const [x, y] of [[640, 470], [700, 420], [600, 520], [760, 380], [680, 500], [560, 560]]) { await p.mouse.click(x, y); await p.waitForTimeout(800); if (await p.getByRole('dialog').count()) { hit = await p.getByRole('dialog').innerText(); if (/model year/.test(hit)) break; await p.getByRole('button', { name: 'Close', exact: true }).click(); await p.waitForTimeout(300) } }
    if (!hit || !/model year/.test(hit)) throw new Error('tapping a simulated fault opened nothing'); console.log('tap:', hit.split('\n').filter(Boolean)[2]); await s('tap')
    await p.getByRole('button', { name: 'Close', exact: true }).click(); await p.getByRole('button', { name: 'Switch between' }).click()
    await p.locator('.time [role=slider]').press('End'); await s('end-light'); await p.locator('.time [role=slider]').press('Home'); await s('start')
    await p.getByRole('switch', { name: 'Show Simulated earthquakes' }).click(); await wait(p)
    if (!await p.getByRole('switch', { name: 'Show Fault surfaces' }).isChecked() || !await p.getByRole('switch', { name: 'Show Seismic velocity' }).isChecked() || await p.locator('.time').count()) throw new Error('the earlier view did not come back')
  }],
  // Step to eruptions and recorded quakes, tap one, then swap to the simulation and back out.
  past: [{ viewport: { width: 1400, height: 860 } }, async (p, s) => {
    const sw = n => p.getByRole('switch', { name: 'Show ' + n }), next = p.getByRole('button', { name: 'Go to the next event' }), bar = () => p.locator('.time').innerText()
    await sw('Past quakes').click(); await next.click(); await wait(p); const a = await bar(); console.log('first:', a.split('\n').join(' | ')); if (!/Mangatete Fault: earthquake about/.test(a)) throw new Error('wrong first event')
    let t = '', dated = false; for (let i = 0; i < 160 && !/Taupō eruption/.test(t); i++) { await next.click(); t = await bar(); dated ||= /Hokuri Creek: earthquake about/.test(t) } await wait(p); console.log('Taupō:', t.split('\n').join(' | ')); if (!dated) throw new Error('no dated Alpine Fault earthquake'); if (!/Taupō eruption/.test(t)) throw new Error('wrong eruption'); await s('taupo')
    await p.locator('.time [role=slider]').press('End'); await wait(p); const z = await bar(); console.log('end:', z.split('\n').join(' | ')); if (!/East Cape/.test(z) || await next.isEnabled()) throw new Error('wrong last event'); await s('today')
    await p.locator('.time [role=slider]').press('Home'); await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(p); await wait(p); const q = await bar(); console.log('playing:', q.split('\n')[0]); if (/^20,000/.test(q)) throw new Error('time did not move')
    await sw('Simulated').click(); await wait(p); if (await sw('Past quakes').isChecked() || !/Model year/.test(await bar())) throw new Error('two time layers are on')
    await sw('Simulated').click(); if (!await sw('Fault surfaces').isChecked() || !await sw('Seismic velocity').isChecked()) throw new Error('the earlier view did not come back')
  }],
  phonepast: [{ ...devices['iPhone 13'], defaultBrowserType: undefined }, async (p, s) => {
    await p.getByRole('button', { name: 'Layers' }).tap(); await p.getByRole('switch', { name: 'Show Past quakes' }).tap(); await p.getByRole('button', { name: 'Close Layers' }).tap()
    await p.locator('.time [role=slider]').press('End'); await wait(p); await s('bar'); let hit = null
    for (let y = 230; y < 480 && !hit; y += 14) for (let x = 60; x < 340 && !hit; x += 40) { await p.touchscreen.tap(x, y); await p.waitForTimeout(60); if (await p.getByRole('dialog').count()) { const d = await p.getByRole('dialog').innerText(); if (/(earthquake, magnitude|eruption,|: earthquake) /.test(d)) hit = d; else { await p.getByRole('button', { name: 'Close', exact: true }).tap(); await p.waitForTimeout(250) } } }
    if (!hit) throw new Error('tapping a mark opened nothing'); console.log('tap:', hit.split('\n').filter(Boolean)[2]); await s('tap')
  }],
  // Every other region opens from its link, shows its faults and plays its time layer.
  regions: [{ viewport: { width: 1400, height: 860 } }, async (p, s) => {
    for (const [id, name, sw, want] of [['california', 'California', 'Simulated', /Last large quake: magnitude/], ['spain', 'Southeast Spain', 'Simulated', /Last large quake: magnitude/], ['italy', 'Central Italy', 'Simulated', /Last large quake: magnitude/], ['world', 'World', 'Dated', /earthquake/]]) {
      await p.goto(url + '?region=' + id); await wait(p); if (!(await p.getByRole('combobox', { name: 'Region' }).innerText()).includes(name)) throw new Error('wrong region: ' + id)
      await p.getByRole('switch', { name: 'Show ' + sw }).click(); const next = p.getByRole('button', { name: 'Go to the next' }); await next.click(); await wait(p)
      const t = await p.locator('.time').innerText(); console.log(id + ':', t.split('\n').join(' | ')); if (!want.test(t)) throw new Error('nothing happened in ' + id); await s(id)
    }
    await p.getByRole('combobox', { name: 'Region' }).click(); await p.getByRole('option', { name: 'New Zealand' }).click(); await wait(p); if (p.url().includes('region=')) throw new Error('did not return to New Zealand')
  }],
  phonetime: [{ ...devices['iPhone 13'], defaultBrowserType: undefined }, async (p, s) => {
    await p.getByRole('button', { name: 'Layers' }).tap(); await p.getByRole('switch', { name: 'Show Simulated earthquakes' }).tap(); await s('sheet'); await p.getByRole('button', { name: 'Close Layers' }).tap(); await wait(p); await s('bar')
  }],
  phonelocal: [{ ...devices['iPhone 13'], defaultBrowserType: undefined }, async (p, s) => {
    await p.getByRole('button', { name: 'Layers' }).tap(); await p.getByRole('button', { name: 'Zoom to Napier' }).tap(); await wait(p); await s('napier')
  }],
}
if (require.main === module) (async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const want = (process.env.ONLY || Object.keys(scenes).join()).split(',')
  await Promise.all(want.map(n => run(b, n, ...scenes[n])))
  await b.close()
})()
